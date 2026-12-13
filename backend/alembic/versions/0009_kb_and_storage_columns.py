"""Add Northstar knowledge base tables, interview storage paths, and decision final_decision."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0009_kb_and_storage_columns"
down_revision = "0008_workforce_imports"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "knowledge_documents",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "organization_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("doc_type", sa.String(length=64), nullable=False),
        sa.Column("source_filename", sa.String(length=255), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column(
            "metadata_json",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_knowledge_documents_org", "knowledge_documents", ["organization_id"])
    op.create_index("ix_knowledge_documents_type", "knowledge_documents", ["doc_type"])
    op.create_index("ix_knowledge_documents_hash", "knowledge_documents", ["content_hash"])

    op.create_table(
        "knowledge_chunks",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "document_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("knowledge_documents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "organization_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("section_heading", sa.String(length=255), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("token_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "embedding",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
            server_default=sa.text("'[]'"),
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_knowledge_chunks_doc", "knowledge_chunks", ["document_id"])
    op.create_index("ix_knowledge_chunks_org", "knowledge_chunks", ["organization_id"])

    op.add_column("interviews", sa.Column("audio_storage_path", sa.String(length=500), nullable=True))
    op.add_column("interviews", sa.Column("resume_storage_path", sa.String(length=500), nullable=True))
    op.add_column("interviews", sa.Column("feedback_report_filename", sa.String(length=255), nullable=True))
    op.add_column("interviews", sa.Column("feedback_report_storage_path", sa.String(length=500), nullable=True))
    op.add_column("interviews", sa.Column("feedback_report_text", sa.Text(), nullable=True))

    op.add_column("decision_records", sa.Column("final_decision", sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column("decision_records", "final_decision")
    op.drop_column("interviews", "feedback_report_text")
    op.drop_column("interviews", "feedback_report_storage_path")
    op.drop_column("interviews", "feedback_report_filename")
    op.drop_column("interviews", "resume_storage_path")
    op.drop_column("interviews", "audio_storage_path")
    op.drop_index("ix_knowledge_chunks_org", table_name="knowledge_chunks")
    op.drop_index("ix_knowledge_chunks_doc", table_name="knowledge_chunks")
    op.drop_table("knowledge_chunks")
    op.drop_index("ix_knowledge_documents_hash", table_name="knowledge_documents")
    op.drop_index("ix_knowledge_documents_type", table_name="knowledge_documents")
    op.drop_index("ix_knowledge_documents_org", table_name="knowledge_documents")
    op.drop_table("knowledge_documents")
