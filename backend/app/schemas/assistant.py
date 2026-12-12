"""Pydantic schemas for Talk to Clara contextual assistant."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator


PageContextType = Literal[
    "overview",
    "role_integrity",
    "evaluation_integrity",
    "decision_records",
    "workforce_equity",
]


class AssistantChatRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    page_context: PageContextType = "overview"
    record_id: str | None = Field(default=None, max_length=120)
    record_type: Literal["role", "interview", "decision_record", "finding"] | None = None

    @field_validator("question")
    @classmethod
    def _strip_question(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Question cannot be blank.")
        return cleaned


class AssistantCitation(BaseModel):
    source_type: str
    record_id: str
    label: str
    excerpt: str


class AssistantLLMOutput(BaseModel):
    answer: str = Field(min_length=10, max_length=4000)
    citations: list[AssistantCitation]


class AssistantChatResponse(BaseModel):
    answer: str
    citations: list[AssistantCitation]
    page_context: PageContextType
    ai_provider: str
    ai_model: str
