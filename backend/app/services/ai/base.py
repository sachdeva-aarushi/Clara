"""AI provider adapter interface and health metadata contract."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import TypeVar

from pydantic import BaseModel

TModel = TypeVar("TModel", bound=BaseModel)


@dataclass(frozen=True)
class AIHealthStatus:
    """Non-network configuration status for the configured AI provider."""

    provider: str
    model: str
    configured: bool


class AIProvider(ABC):
    """Abstract adapter for all LLM interactions in Clara."""

    provider_name: str
    model_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if the provider has valid non-placeholder credentials."""

    @abstractmethod
    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.2,
        max_tokens: int | None = None,
    ) -> str:
        """Generate a plain-text completion from the AI provider."""

    @abstractmethod
    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
        *,
        temperature: float = 0.1,
        max_tokens: int | None = None,
    ) -> TModel:
        """Generate and validate a Pydantic-structured output from the AI provider."""
