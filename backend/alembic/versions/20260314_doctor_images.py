"""add doctor image fields

Revision ID: 20260314_doctor_images
Revises: 20260309_event_archived
Create Date: 2026-03-14
"""
from alembic import op
import sqlalchemy as sa

revision = '20260314_doctor_images'
down_revision = '20260309_event_archived'
branch_labels = None
depends_on = None

def upgrade():
    op.add_column('doctors', sa.Column('header_image_path', sa.String(500), nullable=True))
    op.add_column('doctors', sa.Column('logo_image_path', sa.String(500), nullable=True))

def downgrade():
    op.drop_column('doctors', 'logo_image_path')
    op.drop_column('doctors', 'header_image_path')
