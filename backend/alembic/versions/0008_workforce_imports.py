"""Add workforce_imports table for versioned CSV intake, mapping, and lineage."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0008_workforce_imports"
down_revision = "0007_interview_resume_storage"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "workforce_imports",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "organization_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("dataset_type", sa.String(length=40), nullable=False),
        sa.Column("dataset_version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("status", sa.String(length=40), nullable=False, server_default=sa.text("'previewed'")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("record_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "detected_columns",
            sa.JSON().with_variant(postgresql.JSONB(), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "column_mapping",
            sa.JSON().with_variant(postgresql.JSONB(), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "validation_summary",
            sa.JSON().with_variant(postgresql.JSONB(), "postgresql"),
            nullable=False,
        ),
        sa.Column(
            "parsed_rows",
            sa.JSON().with_variant(postgresql.JSONB(), "postgresql"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_workforce_imports_organization_id", "workforce_imports", ["organization_id"])
    op.create_index("ix_workforce_imports_dataset_type", "workforce_imports", ["dataset_type"])
    op.create_index("ix_workforce_imports_status", "workforce_imports", ["status"])
    op.create_index("ix_workforce_imports_is_active", "workforce_imports", ["is_active"])


def downgrade() -> None:
    op.drop_index("ix_workforce_imports_is_active", table_name="workforce_imports")
    op.drop_index("ix_workforce_imports_status", table_name="workforce_imports")
    op.drop_index("ix_workforce_imports_dataset_type", table_name="workforce_imports")
    op.drop_index("ix_workforce_imports_organization_id", table_name="workforce_imports")
    op.drop_table("workforce_imports")
