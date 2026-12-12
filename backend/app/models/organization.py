"""Organization ORM model representing the single-tenant enterprise workspace."""

from datetime import datetime, timezone
from typing import TYPE_CHECKING
import uuid

from sqlalchemy import Boolean, DateTime, String, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.audit_event import AuditEvent
    from app.models.candidate import Candidate
    from app.models.decision_record import DecisionRecord
    from app.models.evaluation import Evaluation
    from app.models.evaluation_comparison import EvaluationComparison
    from app.models.finding import Finding
    from app.models.interview import Interview
    from app.models.role import Role
    from app.models.workforce import HiringFunnelRecord, WorkforceEmployee


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Organization(Base):
    """Enterprise tenant workspace (e.g., Northstar Technologies)."""

    __tablename__ = "organizations"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(
        String(120),
        unique=True,
        nullable=False,
        index=True,
    )
    industry: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_demo: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default=text("true"),
    )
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

    audit_events: Mapped[list["AuditEvent"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    roles: Mapped[list["Role"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    candidates: Mapped[list["Candidate"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    interviews: Mapped[list["Interview"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    evaluations: Mapped[list["Evaluation"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    evaluation_comparisons: Mapped[list["EvaluationComparison"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    decision_records: Mapped[list["DecisionRecord"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    workforce_employees: Mapped[list["WorkforceEmployee"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
    hiring_funnel_records: Mapped[list["HiringFunnelRecord"]] = relationship(
        back_populates="organization",
        cascade="all, delete-orphan",
    )
