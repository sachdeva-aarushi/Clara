"""Create Workforce Equity tables: workforce_employees and hiring_funnel_records.

Revision ID: 0005_workforce_equity
Revises: 0004_stage3_decision_records
Create Date: 2026-12-12 14:15:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_workforce_equity"
down_revision: Union[str, Sequence[str], None] = "0004_stage3_decision_records"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "workforce_employees",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("organization_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("snapshot_period", sa.String(length=40), nullable=False),
        sa.Column("employee_code", sa.String(length=64), nullable=False),
        sa.Column("department", sa.String(length=120), nullable=False),
        sa.Column("job_family", sa.String(length=120), nullable=False),
        sa.Column("level", sa.String(length=40), nullable=False),
        sa.Column("level_rank", sa.Integer(), nullable=False),
        sa.Column("is_leadership", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("demographic_group", sa.String(length=80), nullable=True),
        sa.Column("demographic_reported", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("base_salary", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("total_compensation", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("tenure_years", sa.Numeric(precision=5, scale=2), server_default=sa.text("0"), nullable=False),
        sa.Column("promoted_in_period", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("retained_in_period", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("is_demo", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name="fk_workforce_employees_organization_id_organizations",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_workforce_employees"),
        sa.UniqueConstraint(
            "organization_id",
            "snapshot_period",
            "employee_code",
            name="uq_workforce_employees_org_period_code",
        ),
    )
    op.create_index("ix_workforce_employees_organization_id", "workforce_employees", ["organization_id"], unique=False)
    op.create_index("ix_workforce_employees_snapshot_period", "workforce_employees", ["snapshot_period"], unique=False)
    op.create_index("ix_workforce_employees_employee_code", "workforce_employees", ["employee_code"], unique=False)
    op.create_index("ix_workforce_employees_department", "workforce_employees", ["department"], unique=False)
    op.create_index("ix_workforce_employees_job_family", "workforce_employees", ["job_family"], unique=False)
    op.create_index("ix_workforce_employees_level", "workforce_employees", ["level"], unique=False)
    op.create_index("ix_workforce_employees_is_leadership", "workforce_employees", ["is_leadership"], unique=False)
    op.create_index("ix_workforce_employees_demographic_group", "workforce_employees", ["demographic_group"], unique=False)

    op.create_table(
        "hiring_funnel_records",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("organization_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("snapshot_period", sa.String(length=40), nullable=False),
        sa.Column("record_code", sa.String(length=64), nullable=False),
        sa.Column("department", sa.String(length=120), nullable=False),
        sa.Column("job_family", sa.String(length=120), nullable=False),
        sa.Column("level", sa.String(length=40), nullable=False),
        sa.Column("demographic_group", sa.String(length=80), nullable=True),
        sa.Column("demographic_reported", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("stage_applied", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("stage_screen", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("stage_onsite", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("stage_offer", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("stage_hired", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_demo", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name="fk_hiring_funnel_records_organization_id_organizations",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_hiring_funnel_records"),
        sa.UniqueConstraint(
            "organization_id",
            "snapshot_period",
            "record_code",
            name="uq_hiring_funnel_records_org_period_code",
        ),
    )
    op.create_index("ix_hiring_funnel_records_organization_id", "hiring_funnel_records", ["organization_id"], unique=False)
    op.create_index("ix_hiring_funnel_records_snapshot_period", "hiring_funnel_records", ["snapshot_period"], unique=False)
    op.create_index("ix_hiring_funnel_records_record_code", "hiring_funnel_records", ["record_code"], unique=False)
    op.create_index("ix_hiring_funnel_records_department", "hiring_funnel_records", ["department"], unique=False)
    op.create_index("ix_hiring_funnel_records_job_family", "hiring_funnel_records", ["job_family"], unique=False)
    op.create_index("ix_hiring_funnel_records_level", "hiring_funnel_records", ["level"], unique=False)
    op.create_index("ix_hiring_funnel_records_demographic_group", "hiring_funnel_records", ["demographic_group"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_hiring_funnel_records_demographic_group", table_name="hiring_funnel_records")
    op.drop_index("ix_hiring_funnel_records_level", table_name="hiring_funnel_records")
    op.drop_index("ix_hiring_funnel_records_job_family", table_name="hiring_funnel_records")
    op.drop_index("ix_hiring_funnel_records_department", table_name="hiring_funnel_records")
    op.drop_index("ix_hiring_funnel_records_record_code", table_name="hiring_funnel_records")
    op.drop_index("ix_hiring_funnel_records_snapshot_period", table_name="hiring_funnel_records")
    op.drop_index("ix_hiring_funnel_records_organization_id", table_name="hiring_funnel_records")
    op.drop_table("hiring_funnel_records")

    op.drop_index("ix_workforce_employees_demographic_group", table_name="workforce_employees")
    op.drop_index("ix_workforce_employees_is_leadership", table_name="workforce_employees")
    op.drop_index("ix_workforce_employees_level", table_name="workforce_employees")
    op.drop_index("ix_workforce_employees_job_family", table_name="workforce_employees")
    op.drop_index("ix_workforce_employees_department", table_name="workforce_employees")
    op.drop_index("ix_workforce_employees_employee_code", table_name="workforce_employees")
    op.drop_index("ix_workforce_employees_snapshot_period", table_name="workforce_employees")
    op.drop_index("ix_workforce_employees_organization_id", table_name="workforce_employees")
    op.drop_table("workforce_employees")
