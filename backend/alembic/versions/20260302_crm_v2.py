"""crm v2 pipelines reports checklists

Revision ID: 20260302_crm_v2
Revises: 
Create Date: 2026-03-02 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa

revision = "20260302_crm_v2"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    def has_table(name: str) -> bool:
        return name in inspector.get_table_names()

    def has_column(table: str, column: str) -> bool:
        if not has_table(table):
            return False
        return column in {c["name"] for c in inspector.get_columns(table)}

    if not has_table("pipelines"):
        op.create_table(
            "pipelines",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id"), nullable=False),
            sa.Column("name", sa.String(length=200), nullable=False),
            sa.Column("is_default", sa.Boolean, server_default=sa.text("false"), nullable=False),
            sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
        op.execute("CREATE INDEX IF NOT EXISTS ix_pipelines_org ON pipelines (organization_id)")

    if not has_table("pipeline_stages"):
        op.create_table(
            "pipeline_stages",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id"), nullable=False),
            sa.Column("pipeline_id", sa.Integer, sa.ForeignKey("pipelines.id"), nullable=False),
            sa.Column("name", sa.String(length=200), nullable=False),
            sa.Column("order", sa.Integer, nullable=False, server_default="0"),
            sa.Column("color", sa.String(length=20), nullable=False, server_default="#6B7280"),
            sa.Column("sla_hours", sa.Integer, nullable=True),
            sa.Column("is_won", sa.Boolean, server_default=sa.text("false"), nullable=False),
            sa.Column("is_lost", sa.Boolean, server_default=sa.text("false"), nullable=False),
            sa.Column("requires_checklist_complete", sa.Boolean, server_default=sa.text("false"), nullable=False),
            sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
        op.execute("CREATE INDEX IF NOT EXISTS ix_pipeline_stages_org ON pipeline_stages (organization_id)")
        op.execute("CREATE INDEX IF NOT EXISTS ix_pipeline_stages_pipeline ON pipeline_stages (pipeline_id, \"order\")")

    if not has_table("deal_stage_history"):
        op.create_table(
            "deal_stage_history",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("budget_id", sa.Integer, sa.ForeignKey("budgets.id"), nullable=False),
            sa.Column("pipeline_id", sa.Integer, sa.ForeignKey("pipelines.id"), nullable=False),
            sa.Column("stage_id", sa.Integer, sa.ForeignKey("pipeline_stages.id"), nullable=False),
            sa.Column("entered_at", sa.DateTime, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
            sa.Column("left_at", sa.DateTime, nullable=True),
            sa.Column("duration_hours", sa.Float, nullable=True),
        )
        op.execute("CREATE INDEX IF NOT EXISTS ix_deal_stage_history_budget ON deal_stage_history (budget_id)")

    if not has_table("surgery_checklists"):
        op.create_table(
            "surgery_checklists",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id"), nullable=False),
            sa.Column("name", sa.String(length=200), nullable=False),
            sa.Column("procedure_name", sa.String(length=200), nullable=True),
            sa.Column("is_default", sa.Boolean, server_default=sa.text("false"), nullable=False),
            sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
        op.execute("CREATE INDEX IF NOT EXISTS ix_surgery_checklists_org ON surgery_checklists (organization_id)")

    if not has_table("checklist_items"):
        op.create_table(
            "checklist_items",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id"), nullable=False),
            sa.Column("checklist_id", sa.Integer, sa.ForeignKey("surgery_checklists.id"), nullable=False),
            sa.Column("title", sa.String(length=200), nullable=False),
            sa.Column("is_required", sa.Boolean, server_default=sa.text("true"), nullable=False),
            sa.Column("sort_order", sa.Integer, nullable=False, server_default="0"),
        )
        op.execute("CREATE INDEX IF NOT EXISTS ix_checklist_items_checklist ON checklist_items (checklist_id, sort_order)")

    if not has_table("deal_checklist_status"):
        op.create_table(
            "deal_checklist_status",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("budget_id", sa.Integer, sa.ForeignKey("budgets.id"), nullable=False),
            sa.Column("checklist_item_id", sa.Integer, sa.ForeignKey("checklist_items.id"), nullable=False),
            sa.Column("done", sa.Boolean, server_default=sa.text("false"), nullable=False),
            sa.Column("done_at", sa.DateTime, nullable=True),
            sa.Column("done_by_user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=True),
        )
        op.execute("CREATE INDEX IF NOT EXISTS ix_deal_checklist_status_budget ON deal_checklist_status (budget_id)")

    if not has_column("budgets", "pipeline_id"):
        op.add_column("budgets", sa.Column("pipeline_id", sa.Integer, sa.ForeignKey("pipelines.id"), nullable=True))
    if not has_column("budgets", "pipeline_stage_id"):
        op.add_column("budgets", sa.Column("pipeline_stage_id", sa.Integer, sa.ForeignKey("pipeline_stages.id"), nullable=True))
    if not has_column("budgets", "checklist_id"):
        op.add_column("budgets", sa.Column("checklist_id", sa.Integer, sa.ForeignKey("surgery_checklists.id"), nullable=True))

    op.execute("CREATE INDEX IF NOT EXISTS ix_budgets_org ON budgets (organization_id)")
    op.execute("CREATE INDEX IF NOT EXISTS ix_budgets_created ON budgets (created_at)")
    op.execute("CREATE INDEX IF NOT EXISTS ix_budgets_pipeline ON budgets (pipeline_id, pipeline_stage_id)")
    op.execute("CREATE INDEX IF NOT EXISTS ix_budgets_stage ON budgets (stage_id)")


def downgrade() -> None:
    op.drop_index("ix_budgets_stage", table_name="budgets")
    op.drop_index("ix_budgets_pipeline", table_name="budgets")
    op.drop_index("ix_budgets_created", table_name="budgets")
    op.drop_index("ix_budgets_org", table_name="budgets")

    op.drop_column("budgets", "checklist_id")
    op.drop_column("budgets", "pipeline_stage_id")
    op.drop_column("budgets", "pipeline_id")

    op.drop_index("ix_deal_checklist_status_budget", table_name="deal_checklist_status")
    op.drop_table("deal_checklist_status")

    op.drop_index("ix_checklist_items_checklist", table_name="checklist_items")
    op.drop_table("checklist_items")

    op.drop_index("ix_surgery_checklists_org", table_name="surgery_checklists")
    op.drop_table("surgery_checklists")

    op.drop_index("ix_deal_stage_history_budget", table_name="deal_stage_history")
    op.drop_table("deal_stage_history")

    op.drop_index("ix_pipeline_stages_pipeline", table_name="pipeline_stages")
    op.drop_index("ix_pipeline_stages_org", table_name="pipeline_stages")
    op.drop_table("pipeline_stages")

    op.drop_index("ix_pipelines_org", table_name="pipelines")
    op.drop_table("pipelines")
