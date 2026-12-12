"""Add dynamic interview library metadata, processing stage, and archive columns."""

from alembic import op
import sqlalchemy as sa

revision = "0006_dynamic_interview_library"
down_revision = "0005_workforce_equity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("interviews", sa.Column("interviewer_name", sa.String(length=120), nullable=True))
    op.add_column("interviews", sa.Column("interviewer_designation", sa.String(length=120), nullable=True))
    op.add_column("interviews", sa.Column("department", sa.String(length=120), nullable=True))
    op.add_column("interviews", sa.Column("interview_round", sa.String(length=80), nullable=True))
    op.add_column("interviews", sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("interviews", sa.Column("remarks", sa.Text(), nullable=True))
    op.add_column(
        "interviews",
        sa.Column(
            "processing_stage",
            sa.String(length=40),
            nullable=False,
            server_default=sa.text("'scheduled'"),
        ),
    )
    op.add_column("interviews", sa.Column("processing_error", sa.Text(), nullable=True))
    op.add_column(
        "interviews",
        sa.Column(
            "is_archived",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.create_index("ix_interviews_is_archived", "interviews", ["is_archived"])


def downgrade() -> None:
    op.drop_index("ix_interviews_is_archived", table_name="interviews")
    op.drop_column("interviews", "is_archived")
    op.drop_column("interviews", "processing_error")
    op.drop_column("interviews", "processing_stage")
    op.drop_column("interviews", "remarks")
    op.drop_column("interviews", "scheduled_at")
    op.drop_column("interviews", "interview_round")
    op.drop_column("interviews", "department")
    op.drop_column("interviews", "interviewer_designation")
    op.drop_column("interviews", "interviewer_name")
