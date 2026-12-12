"""Create Stage 2 Evaluation Integrity tables and extend findings.

Revision ID: 0003_stage2_evaluation_integrity
Revises: 0002_stage1_role_integrity
Create Date: 2026-12-12 08:00:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0003_stage2_evaluation_integrity"
down_revision: Union[str, Sequence[str], None] = "0002_stage1_role_integrity"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "candidates",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("organization_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("role_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_code", sa.String(length=64), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("qualifications_summary", sa.Text(), nullable=False),
        sa.Column("is_demo", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name="fk_candidates_organization_id_organizations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["role_id"],
            ["roles.id"],
            name="fk_candidates_role_id_roles",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_candidates"),
    )
    op.create_index("ix_candidates_organization_id", "candidates", ["organization_id"], unique=False)
    op.create_index("ix_candidates_role_id", "candidates", ["role_id"], unique=False)
    op.create_index("ix_candidates_candidate_code", "candidates", ["candidate_code"], unique=False)

    op.create_table(
        "interviews",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("organization_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("role_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("rubric_version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("status", sa.String(length=40), server_default=sa.text("'scheduled'"), nullable=False),
        sa.Column("audio_url", sa.String(length=500), nullable=True),
        sa.Column(
            "transcription_mode",
            sa.String(length=40),
            server_default=sa.text("'verified_transcript'"),
            nullable=False,
        ),
        sa.Column(
            "question_set",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("reference_transcript", sa.Text(), nullable=False),
        sa.Column("verified_transcript", sa.Text(), nullable=True),
        sa.Column(
            "transcript_turns",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "extracted_evidence",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("ai_provider", sa.String(length=40), nullable=True),
        sa.Column("ai_model", sa.String(length=120), nullable=True),
        sa.Column("transcribed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("analyzed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name="fk_interviews_organization_id_organizations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["role_id"],
            ["roles.id"],
            name="fk_interviews_role_id_roles",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["candidate_id"],
            ["candidates.id"],
            name="fk_interviews_candidate_id_candidates",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_interviews"),
    )
    op.create_index("ix_interviews_organization_id", "interviews", ["organization_id"], unique=False)
    op.create_index("ix_interviews_role_id", "interviews", ["role_id"], unique=False)
    op.create_index("ix_interviews_candidate_id", "interviews", ["candidate_id"], unique=False)
    op.create_index("ix_interviews_status", "interviews", ["status"], unique=False)

    op.create_table(
        "evaluations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("organization_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("role_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("interview_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("evaluator_name", sa.String(length=120), nullable=False),
        sa.Column("rubric_version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column(
            "scores",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("comments", sa.Text(), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name="fk_evaluations_organization_id_organizations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["role_id"],
            ["roles.id"],
            name="fk_evaluations_role_id_roles",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["interview_id"],
            ["interviews.id"],
            name="fk_evaluations_interview_id_interviews",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_evaluations"),
    )
    op.create_index("ix_evaluations_organization_id", "evaluations", ["organization_id"], unique=False)
    op.create_index("ix_evaluations_role_id", "evaluations", ["role_id"], unique=False)
    op.create_index("ix_evaluations_interview_id", "evaluations", ["interview_id"], unique=False)

    op.create_table(
        "evaluation_comparisons",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("organization_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("role_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("primary_interview_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("secondary_interview_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("primary_evaluation_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("secondary_evaluation_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("rubric_version", sa.Integer(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column(
            "aligned_competencies",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("discrepancy_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("ai_provider", sa.String(length=40), server_default=sa.text("'groq'"), nullable=False),
        sa.Column("ai_model", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name="fk_evaluation_comparisons_organization_id_organizations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["role_id"],
            ["roles.id"],
            name="fk_evaluation_comparisons_role_id_roles",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["primary_interview_id"],
            ["interviews.id"],
            name="fk_evaluation_comparisons_primary_interview_id_interviews",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["secondary_interview_id"],
            ["interviews.id"],
            name="fk_evaluation_comparisons_secondary_interview_id_interviews",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["primary_evaluation_id"],
            ["evaluations.id"],
            name="fk_evaluation_comparisons_primary_evaluation_id_evaluations",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["secondary_evaluation_id"],
            ["evaluations.id"],
            name="fk_evaluation_comparisons_secondary_evaluation_id_evaluations",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_evaluation_comparisons"),
    )
    op.create_index(
        "ix_evaluation_comparisons_organization_id",
        "evaluation_comparisons",
        ["organization_id"],
        unique=False,
    )
    op.create_index(
        "ix_evaluation_comparisons_role_id",
        "evaluation_comparisons",
        ["role_id"],
        unique=False,
    )
    op.create_index(
        "ix_evaluation_comparisons_primary_interview_id",
        "evaluation_comparisons",
        ["primary_interview_id"],
        unique=False,
    )
    op.create_index(
        "ix_evaluation_comparisons_secondary_interview_id",
        "evaluation_comparisons",
        ["secondary_interview_id"],
        unique=False,
    )

    op.add_column("findings", sa.Column("interview_id", sa.Uuid(as_uuid=True), nullable=True))
    op.add_column("findings", sa.Column("evaluation_id", sa.Uuid(as_uuid=True), nullable=True))
    op.add_column("findings", sa.Column("comparison_id", sa.Uuid(as_uuid=True), nullable=True))
    op.add_column(
        "findings",
        sa.Column(
            "paired_evidence",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "fk_findings_interview_id_interviews",
        "findings",
        "interviews",
        ["interview_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_findings_evaluation_id_evaluations",
        "findings",
        "evaluations",
        ["evaluation_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_findings_comparison_id_evaluation_comparisons",
        "findings",
        "evaluation_comparisons",
        ["comparison_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_findings_interview_id", "findings", ["interview_id"], unique=False)
    op.create_index("ix_findings_evaluation_id", "findings", ["evaluation_id"], unique=False)
    op.create_index("ix_findings_comparison_id", "findings", ["comparison_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_findings_comparison_id", table_name="findings")
    op.drop_index("ix_findings_evaluation_id", table_name="findings")
    op.drop_index("ix_findings_interview_id", table_name="findings")
    op.drop_constraint(
        "fk_findings_comparison_id_evaluation_comparisons", "findings", type_="foreignkey"
    )
    op.drop_constraint("fk_findings_evaluation_id_evaluations", "findings", type_="foreignkey")
    op.drop_constraint("fk_findings_interview_id_interviews", "findings", type_="foreignkey")
    op.drop_column("findings", "paired_evidence")
    op.drop_column("findings", "comparison_id")
    op.drop_column("findings", "evaluation_id")
    op.drop_column("findings", "interview_id")

    op.drop_index(
        "ix_evaluation_comparisons_secondary_interview_id", table_name="evaluation_comparisons"
    )
    op.drop_index(
        "ix_evaluation_comparisons_primary_interview_id", table_name="evaluation_comparisons"
    )
    op.drop_index("ix_evaluation_comparisons_role_id", table_name="evaluation_comparisons")
    op.drop_index(
        "ix_evaluation_comparisons_organization_id", table_name="evaluation_comparisons"
    )
    op.drop_table("evaluation_comparisons")

    op.drop_index("ix_evaluations_interview_id", table_name="evaluations")
    op.drop_index("ix_evaluations_role_id", table_name="evaluations")
    op.drop_index("ix_evaluations_organization_id", table_name="evaluations")
    op.drop_table("evaluations")

    op.drop_index("ix_interviews_status", table_name="interviews")
    op.drop_index("ix_interviews_candidate_id", table_name="interviews")
    op.drop_index("ix_interviews_role_id", table_name="interviews")
    op.drop_index("ix_interviews_organization_id", table_name="interviews")
    op.drop_table("interviews")

    op.drop_index("ix_candidates_candidate_code", table_name="candidates")
    op.drop_index("ix_candidates_role_id", table_name="candidates")
    op.drop_index("ix_candidates_organization_id", table_name="candidates")
    op.drop_table("candidates")
