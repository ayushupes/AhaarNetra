import json
from abc import ABC, abstractmethod
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.core.config import get_settings


class SynthesizedAIResponse(BaseModel):
    summary: str = Field(min_length=1)
    scientific_detail: str = ""
    uncertainty_note: str | None = None


class AIProviderResult(BaseModel):
    provider_name: str
    structured: SynthesizedAIResponse
    tokens_used: int = 0


class BaseAIProvider(ABC):
    name: str

    @abstractmethod
    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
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
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.gemini_api_key:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
            )
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": settings.ai_max_tokens,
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
                parsed = SynthesizedAIResponse.model_validate_json(text)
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
            )


class OpenAIProvider(BaseAIProvider):
    name = "openai"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.openai_api_key:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
            )
        payload = {
            "model": settings.openai_model,
            "temperature": 0.2,
            "max_tokens": settings.ai_max_tokens,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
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
                parsed = SynthesizedAIResponse.model_validate_json(text)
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
            )


class OllamaProvider(BaseAIProvider):
    name = "ollama"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        grounded_fallback: SynthesizedAIResponse,
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.ollama_base_url:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
            )
        url = f"{settings.ollama_base_url.rstrip('/')}/api/chat"
        payload: dict[str, Any] = {
            "model": settings.ollama_model,
            "stream": False,
            "format": "json",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        try:
            async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
                resp = await client.post(url, json=payload)
                if resp.status_code != 200:
                    raise RuntimeError("Ollama failed")
                content = resp.json().get("message", {}).get("content", "")
                parsed = SynthesizedAIResponse.model_validate(json.loads(content))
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
    ) -> AIProviderResult:
        settings = get_settings()
        if not settings.groq_api_key:
            return await GroundedOfflineProvider().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                grounded_fallback=grounded_fallback,
            )
        payload = {
            "model": settings.groq_model,
            "temperature": 0.2,
            "max_tokens": settings.ai_max_tokens,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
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
                parsed = SynthesizedAIResponse.model_validate_json(text)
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
            )


def select_provider() -> BaseAIProvider:
    settings = get_settings()
    choice = settings.ai_provider
    if choice == "gemini" or (choice == "auto" and settings.gemini_api_key):
        return GeminiProvider()
    if choice == "groq" or (choice == "auto" and settings.groq_api_key):
        return GroqProvider()
    if choice == "openai" or (choice == "auto" and settings.openai_api_key):
        return OpenAIProvider()
    if choice == "ollama" or (choice == "auto" and settings.ollama_base_url):
        return OllamaProvider()
    return GroundedOfflineProvider()
