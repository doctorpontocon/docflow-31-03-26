"""add event_type to surgery_events

Revision ID: 20260331_event_type
Revises: 20260309_event_archived
Create Date: 2026-03-31 16:00:00.000000
"""
from alembic import op
import sqlalchemy as sa

revision = "20260331_event_type"
down_revision = "20260331_budget_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    cols = {c["name"] for c in inspector.get_columns("surgery_events")}
    if "event_type" not in cols:
        op.add_column("surgery_events", sa.Column("event_type", sa.String(), nullable=False, server_default="surgery"))


def downgrade() -> None:
    op.drop_column("surgery_events", "event_type")
