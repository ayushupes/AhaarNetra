import json
import logging
import re
from abc import ABC, abstractmethod
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.core.config import get_settings

logger = logging.getLogger("aahar_netra.ai_providers")


class SynthesizedAIResponse(BaseModel):
    summary: str = Field(min_length=1)
    scientific_detail: str = ""
    uncertainty_note: str | None = None
    follow_ups: list[str] = Field(default_factory=list)
    suggested_actions: list[dict[str, Any]] = Field(default_factory=list)


class AIProviderResult(BaseModel):
    provider_name: str
    structured: SynthesizedAIResponse
    tokens_used: int = 0


def _parse_ai_response(raw_text: str) -> SynthesizedAIResponse:
    """Parse structured JSON even if wrapped in markdown fences, or wrap clean prose gracefully."""
    text = (raw_text or "").strip()
    if not text:
        raise ValueError("Empty LLM response")

    # Strip ```json ... ``` wrappers
    fenced = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE | re.DOTALL).strip()
    try:
        return SynthesizedAIResponse.model_validate_json(fenced)
    except Exception:
        pass

    match = re.search(r"\{.*\}", fenced, flags=re.DOTALL)
    if match:
        try:
            data = json.loads(match.group(0))
            if isinstance(data, dict) and data.get("summary"):
                return SynthesizedAIResponse.model_validate(data)
        except Exception:
            pass

    return SynthesizedAIResponse(
        summary=fenced,
        scientific_detail="",
        uncertainty_note=None,
        follow_ups=[],
    )


class BaseAIProvider(ABC):
    name: str

    @abstractmethod
    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
        history: list[dict[str, str]] | None = None,
    ) -> AIProviderResult:
        raise NotImplementedError


class GroundedOfflineProvider(BaseAIProvider):
    name = "grounded_rag_deterministic"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
        history: list[dict[str, str]] | None = None,
    ) -> AIProviderResult:
        return AIProviderResult(
            provider_name=self.name,
            structured=grounded_fallback,
            tokens_used=0,
        )


class GeminiProvider(BaseAIProvider):
    name = "gemini"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
        history: list[dict[str, str]] | None = None,
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY missing")

        contents: list[dict[str, Any]] = []
        for turn in (history or [])[-6:]:
            role = "model" if turn.get("role") == "assistant" else "user"
            txt = (turn.get("content") or "").strip()
            if txt:
                contents.append({"role": role, "parts": [{"text": txt[:1200]}]})
        contents.append({"role": "user", "parts": [{"text": user_prompt}]})

        candidate_models = []
        for m in [
            settings.gemini_model,
            "gemini-2.5-flash-lite",
            "gemini-2.0-flash",
            "gemini-1.5-flash",
        ]:
            if m and m not in candidate_models:
                candidate_models.append(m)

        last_err = "unavailable"
        for model_name in candidate_models:
            try:
                res = await self._call_model(
                    model_name, settings.gemini_api_key, system_prompt, contents, settings
                )
                if res:
                    return res
            except Exception as exc:
                last_err = type(exc).__name__
                logger.warning("Gemini model (%s) failed: %s", model_name, last_err)
        raise RuntimeError(f"Gemini unavailable: {last_err}")

    async def _call_model(
        self,
        model_name: str,
        api_key: str,
        system_prompt: str,
        contents: list[dict[str, Any]],
        settings: Any,
    ) -> AIProviderResult | None:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model_name}:generateContent"
        )
        gen_cfg: dict[str, Any] = {
            "temperature": 0.55,
            "maxOutputTokens": min(max(settings.ai_max_tokens, 900), 1400),
            "responseMimeType": "application/json",
        }
        # Disable multi-second hidden CoT thinking on 2.5 models for crisp ~0.8s voice latency
        if "2.5" in model_name:
            gen_cfg["thinkingConfig"] = {"thinkingBudget": 0}

        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": gen_cfg,
        }
        per_model_timeout = min(float(settings.ai_timeout_seconds or 10.0), 10.0)
        async with httpx.AsyncClient(timeout=per_model_timeout) as client:
            resp = await client.post(url, params={"key": api_key}, json=payload)
            if resp.status_code != 200:
                logger.warning(
                    "Gemini HTTP %s on model=%s body=%s",
                    resp.status_code,
                    model_name,
                    (resp.text or "")[:180],
                )
                return None
            data = resp.json()
            parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
            non_thought_texts = [
                p.get("text", "") for p in parts if not p.get("thought") and p.get("text")
            ]
            text = "".join(non_thought_texts) if non_thought_texts else (parts[0].get("text", "") if parts else "")
            parsed = _parse_ai_response(text)
            usage = data.get("usageMetadata", {}).get("totalTokenCount", 0)
            return AIProviderResult(
                provider_name=f"gemini:{model_name}",
                structured=parsed,
                tokens_used=int(usage or 0),
            )


def _build_openai_messages(
    system_prompt: str, user_prompt: str, history: list[dict[str, str]] | None
) -> list[dict[str, str]]:
    msgs = [{"role": "system", "content": system_prompt}]
    for turn in (history or [])[-8:]:
        role = "assistant" if turn.get("role") == "assistant" else "user"
        txt = (turn.get("content") or "").strip()
        if txt:
            msgs.append({"role": role, "content": txt[:1500]})
    msgs.append({"role": "user", "content": user_prompt})
    return msgs


class OpenAIProvider(BaseAIProvider):
    name = "openai"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
        history: list[dict[str, str]] | None = None,
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.openai_api_key:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
                history=history,
            )
        payload = {
            "model": settings.openai_model,
            "temperature": 0.4,
            "max_tokens": max(settings.ai_max_tokens, 1400),
            "response_format": {"type": "json_object"},
            "messages": _build_openai_messages(system_prompt, user_prompt, history),
        }
        try:
            async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json=payload,
                )
                if resp.status_code != 200:
                    raise RuntimeError(f"OpenAI HTTP {resp.status_code}")
                data = resp.json()
                text = data["choices"][0]["message"]["content"]
                parsed = _parse_ai_response(text)
                tokens = data.get("usage", {}).get("total_tokens", 0)
                return AIProviderResult(
                    provider_name=f"openai:{settings.openai_model}",
                    structured=parsed,
                    tokens_used=int(tokens or 0),
                )
        except Exception:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
                history=history,
            )


class OllamaProvider(BaseAIProvider):
    name = "ollama"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
        history: list[dict[str, str]] | None = None,
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.ollama_base_url:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
                history=history,
            )
        url = f"{settings.ollama_base_url.rstrip('/')}/api/chat"
        payload: dict[str, Any] = {
            "model": settings.ollama_model,
            "stream": False,
            "format": "json",
            "messages": _build_openai_messages(system_prompt, user_prompt, history),
        }
        try:
            async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
                resp = await client.post(url, json=payload)
                if resp.status_code != 200:
                    raise RuntimeError("Ollama failed")
                content = resp.json().get("message", {}).get("content", "")
                parsed = _parse_ai_response(content)
                return AIProviderResult(
                    provider_name=f"ollama:{settings.ollama_model}",
                    structured=parsed,
                    tokens_used=0,
                )
        except Exception:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
                history=history,
            )


class GroqProvider(BaseAIProvider):
    """Free-tier friendly OpenAI-compatible fast inference provider."""
    name = "groq"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
        history: list[dict[str, str]] | None = None,
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.groq_api_key:
            raise RuntimeError("GROQ_API_KEY missing")
        payload = {
            "model": settings.groq_model,
            "temperature": 0.6,
            "max_tokens": max(settings.ai_max_tokens, 1400),
            "response_format": {"type": "json_object"},
            "messages": _build_openai_messages(system_prompt, user_prompt, history),
        }
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.groq_api_key}"},
                json=payload,
            )
            if resp.status_code != 200:
                logger.warning("Groq HTTP %s", resp.status_code)
                raise RuntimeError(f"Groq HTTP {resp.status_code}")
            data = resp.json()
            text = data["choices"][0]["message"]["content"]
            parsed = _parse_ai_response(text)
            tokens = data.get("usage", {}).get("total_tokens", 0)
            return AIProviderResult(
                provider_name=f"groq:{settings.groq_model}",
                structured=parsed,
                tokens_used=int(tokens or 0),
            )


class CascadingAutoProvider(BaseAIProvider):
    """Tries configured live providers in order (Groq / Gemini / OpenAI / Ollama) with automatic failover."""
    name = "auto_cascade"

    def __init__(self, chain: list[BaseAIProvider]):
        self.chain = chain

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
        history: list[dict[str, str]] | None = None,
    ) -> AIProviderResult:
        for prov in self.chain:
            try:
                return await prov.generate_structured(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    grounded_fallback=grounded_fallback,
                    history=history,
                )
            except Exception as exc:
                logger.warning("Provider %s failed (%s); cascading next.", prov.name, type(exc).__name__)
        return await GroundedOfflineProvider().generate_structured(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            grounded_fallback=grounded_fallback,
            history=history,
        )


def select_provider() -> BaseAIProvider:
    settings = get_settings()
    choice = settings.ai_provider
    if choice == "offline":
        return GroundedOfflineProvider()
    if choice == "gemini":
        return CascadingAutoProvider([GeminiProvider()])
    if choice == "groq":
        return CascadingAutoProvider([GroqProvider()])
    if choice == "openai":
        return CascadingAutoProvider([OpenAIProvider()])
    if choice == "ollama":
        return CascadingAutoProvider([OllamaProvider()])

    # Auto selection: build resilient live cascade so having BOTH Groq and Gemini gives mutual failover
    chain: list[BaseAIProvider] = []
    if settings.groq_api_key:
        chain.append(GroqProvider())
    if settings.gemini_api_key:
        chain.append(GeminiProvider())
    if settings.openai_api_key:
        chain.append(OpenAIProvider())
    if settings.ollama_base_url:
        chain.append(OllamaProvider())
    return CascadingAutoProvider(chain) if chain else GroundedOfflineProvider()
