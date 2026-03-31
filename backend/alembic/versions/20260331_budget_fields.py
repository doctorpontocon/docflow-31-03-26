"""add hospital_name and observations to budgets

Revision ID: 20260331_budget_fields
Revises: 20260314_doctor_images
Create Date: 2026-03-31
"""
from alembic import op
import sqlalchemy as sa

revision = "20260331_budget_fields"
down_revision = "20260314_doctor_images"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("budgets", sa.Column("hospital_name", sa.String(300), nullable=True))
    op.add_column("budgets", sa.Column("observations", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("budgets", "observations")
    op.drop_column("budgets", "hospital_name")
