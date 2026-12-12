"""EvaluationComparison ORM model for paired cross-candidate feedback review."""

from datetime import datetime, timezone
from typing import TYPE_CHECKING
import uuid

from sqlalchemy import DateTime, ForeignKey, Integer, JSON, String, Text, Uuid, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.evaluation import Evaluation
    from app.models.finding import Finding
    from app.models.interview import Interview
    from app.models.organization import Organization
    from app.models.role import Role


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class EvaluationComparison(Base):
    """Cross-candidate evaluation comparison grounded in paired transcript and comment excerpts."""

    __tablename__ = "evaluation_comparisons"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("roles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    primary_interview_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("interviews.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    secondary_interview_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("interviews.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    primary_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("evaluations.id", ondelete="CASCADE"),
        nullable=False,
    )
    secondary_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("evaluations.id", ondelete="CASCADE"),
        nullable=False,
    )
    rubric_version: Mapped[int] = mapped_column(Integer, nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    aligned_competencies: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    discrepancy_count: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default=text("0"),
    )
    ai_provider: Mapped[str] = mapped_column(String(40), nullable=False, default="groq")
    ai_model: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        onupdate=_utc_now,
        server_default=func.now(),
    )

    organization: Mapped["Organization"] = relationship(
        back_populates="evaluation_comparisons"
    )
    role: Mapped["Role"] = relationship()
    primary_interview: Mapped["Interview"] = relationship(
        foreign_keys=[primary_interview_id]
    )
    secondary_interview: Mapped["Interview"] = relationship(
        foreign_keys=[secondary_interview_id]
    )
    primary_evaluation: Mapped["Evaluation"] = relationship(
        foreign_keys=[primary_evaluation_id]
    )
    secondary_evaluation: Mapped["Evaluation"] = relationship(
        foreign_keys=[secondary_evaluation_id]
    )
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="comparison",
        cascade="all, delete-orphan",
        order_by="Finding.created_at.asc()",
    )
