"""Create Stage 3 decision_records table.

Revision ID: 0004_stage3_decision_records
Revises: 0003_stage2_evaluation_integrity
Create Date: 2026-12-12 11:10:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0004_stage3_decision_records"
down_revision: Union[str, Sequence[str], None] = "0003_stage2_evaluation_integrity"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "decision_records",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("organization_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("role_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("interview_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("evaluation_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("comparison_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("rubric_version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("record_version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("status", sa.String(length=40), server_default=sa.text("'draft'"), nullable=False),
        sa.Column(
            "compiled_snapshot",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "missing_evidence",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "rationale_draft",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("candidate_facing_summary", sa.Text(), nullable=False),
        sa.Column(
            "candidate_explanation_approved",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column("reviewed_by", sa.String(length=120), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("review_notes", sa.Text(), nullable=True),
        sa.Column("ai_provider", sa.String(length=40), server_default=sa.text("'groq'"), nullable=False),
        sa.Column("ai_model", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name="fk_decision_records_organization_id_organizations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["role_id"],
            ["roles.id"],
            name="fk_decision_records_role_id_roles",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["candidate_id"],
            ["candidates.id"],
            name="fk_decision_records_candidate_id_candidates",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["interview_id"],
            ["interviews.id"],
            name="fk_decision_records_interview_id_interviews",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["evaluation_id"],
            ["evaluations.id"],
            name="fk_decision_records_evaluation_id_evaluations",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["comparison_id"],
            ["evaluation_comparisons.id"],
            name="fk_decision_records_comparison_id_evaluation_comparisons",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_decision_records"),
    )
    op.create_index("ix_decision_records_organization_id", "decision_records", ["organization_id"], unique=False)
    op.create_index("ix_decision_records_role_id", "decision_records", ["role_id"], unique=False)
    op.create_index("ix_decision_records_candidate_id", "decision_records", ["candidate_id"], unique=False)
    op.create_index("ix_decision_records_interview_id", "decision_records", ["interview_id"], unique=False)
    op.create_index("ix_decision_records_evaluation_id", "decision_records", ["evaluation_id"], unique=False)
    op.create_index("ix_decision_records_comparison_id", "decision_records", ["comparison_id"], unique=False)
    op.create_index("ix_decision_records_status", "decision_records", ["status"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_decision_records_status", table_name="decision_records")
    op.drop_index("ix_decision_records_comparison_id", table_name="decision_records")
    op.drop_index("ix_decision_records_evaluation_id", table_name="decision_records")
    op.drop_index("ix_decision_records_interview_id", table_name="decision_records")
    op.drop_index("ix_decision_records_candidate_id", table_name="decision_records")
    op.drop_index("ix_decision_records_role_id", table_name="decision_records")
    op.drop_index("ix_decision_records_organization_id", table_name="decision_records")
    op.drop_table("decision_records")
