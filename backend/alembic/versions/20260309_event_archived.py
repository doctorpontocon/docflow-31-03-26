"""add is_archived to surgery_events

Revision ID: 20260309_event_archived
Revises: 20260309_budget_archived
Create Date: 2026-03-09 01:00:00.000000
"""
from alembic import op
import sqlalchemy as sa

revision = "20260309_event_archived"
down_revision = "20260309_budget_archived"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    cols = {c["name"] for c in inspector.get_columns("surgery_events")}
    if "is_archived" not in cols:
        op.add_column("surgery_events", sa.Column("is_archived", sa.Boolean(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("surgery_events", "is_archived")
