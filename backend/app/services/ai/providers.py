import json
import re
from abc import ABC, abstractmethod
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.core.config import get_settings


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
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
                history=history,
            )
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        contents: list[dict[str, Any]] = []
        for turn in (history or [])[-8:]:
            role = "model" if turn.get("role") == "assistant" else "user"
            txt = (turn.get("content") or "").strip()
            if txt:
                contents.append({"role": role, "parts": [{"text": txt[:1500]}]})
        contents.append({"role": "user", "parts": [{"text": user_prompt}]})

        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "temperature": 0.4,
                "maxOutputTokens": max(settings.ai_max_tokens, 1400),
                "responseMimeType": "application/json",
            },
        }
        try:
            async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
                resp = await client.post(
                    url, params={"key": settings.gemini_api_key}, json=payload
                )
                if resp.status_code != 200:
                    raise RuntimeError(f"Gemini HTTP {resp.status_code}")
                data = resp.json()
                text = (
                    data.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )
                parsed = _parse_ai_response(text)
                usage = data.get("usageMetadata", {}).get("totalTokenCount", 0)
                return AIProviderResult(
                    provider_name=f"gemini:{settings.gemini_model}",
                    structured=parsed,
                    tokens_used=int(usage or 0),
                )
        except Exception:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
                history=history,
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
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
                history=history,
            )
        payload = {
            "model": settings.groq_model,
            "temperature": 0.4,
            "max_tokens": max(settings.ai_max_tokens, 1400),
            "response_format": {"type": "json_object"},
            "messages": _build_openai_messages(system_prompt, user_prompt, history),
        }
        try:
            async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.groq_api_key}"},
                    json=payload,
                )
                if resp.status_code != 200:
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
        except Exception:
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
        return GeminiProvider()
    if choice == "groq":
        return GroqProvider()
    if choice == "openai":
        return OpenAIProvider()
    if choice == "ollama":
        return OllamaProvider()

    # Auto selection priority: Gemini -> Groq (free fast Llama) -> OpenAI -> Ollama -> Deterministic RAG
    if settings.gemini_api_key:
        return GeminiProvider()
    if settings.groq_api_key:
        return GroqProvider()
    if settings.openai_api_key:
        return OpenAIProvider()
    if settings.ollama_base_url:
        return OllamaProvider()
    return GroundedOfflineProvider()
