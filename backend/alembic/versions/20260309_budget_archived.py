"""add is_archived to budgets

Revision ID: 20260309_budget_archived
Revises: 20260302_crm_v2
Create Date: 2026-03-09 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa

revision = "20260309_budget_archived"
down_revision = "20260302_crm_v2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    cols = {c["name"] for c in inspector.get_columns("budgets")}
    if "is_archived" not in cols:
        op.add_column("budgets", sa.Column("is_archived", sa.Boolean(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("budgets", "is_archived")
