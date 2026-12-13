"""Add stored resume_filename and resume_text columns to interviews."""

from alembic import op
import sqlalchemy as sa

revision = "0007_interview_resume_storage"
down_revision = "0006_dynamic_interview_library"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("interviews", sa.Column("resume_filename", sa.String(length=255), nullable=True))
    op.add_column("interviews", sa.Column("resume_text", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("interviews", "resume_text")
    op.drop_column("interviews", "resume_filename")
