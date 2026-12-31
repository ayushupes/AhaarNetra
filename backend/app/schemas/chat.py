from typing import Literal
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=3000)
    session_id: int | None = None
    guest_session_id: str | None = None
    barcode: str | None = None
    product_id: int | None = None
    language: Literal["en", "hi", "hinglish"] = "en"
    jurisdiction: str = "FSSAI"
    user_goal: str | None = None
    include_scan_history: bool = False
    image_context_text: str | None = Field(default=None, max_length=3000)


class CitationOut(BaseModel):
    title: str
    authority: str
    url: str | None = None
    snippet: str | None = None


class SuggestedActionOut(BaseModel):
    type: Literal["log_food", "show_alternatives", "change_quantity", "see_progress"]
    label: str
    barcode: str | None = None
    product_id: int | None = None
    meal_type: str | None = None
    route: str | None = None


class ChatResponse(BaseModel):
    session_id: int
    message_id: int
    answer: str
    summary: str
    scientific_detail: str | None = None
    uncertainty_note: str | None = None
    citations: list[CitationOut] = Field(default_factory=list)
    follow_ups: list[str] = Field(default_factory=list)
    suggested_actions: list[SuggestedActionOut] = Field(default_factory=list)
    agents_used: list[str] = Field(default_factory=list)
    provider_used: str
    tokens_used: int = 0
    latency_ms: int = 0


class AIFeedbackRequest(BaseModel):
    message_id: int | None = None
    rating: Literal["up", "down"]
    comment: str | None = Field(default=None, max_length=1000)
    category: str = "accuracy"
