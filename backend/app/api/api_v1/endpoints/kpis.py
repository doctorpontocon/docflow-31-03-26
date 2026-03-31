from typing import List, Any
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, case
from datetime import datetime, timedelta

from ....api import deps
from ....models.models import User, Budget, BudgetStatus, BudgetStageHistory
from ....schemas import schemas

router = APIRouter()

@router.get("/metrics", response_model=schemas.KPIs)
def get_metrics(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
    days: int = 30
) -> Any:
    start_date = datetime.utcnow() - timedelta(days=days)
    
    query = db.query(Budget).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.created_at >= start_date
    )
    
    total = query.count()
    won = query.filter(Budget.status == BudgetStatus.WON).count()
    lost = query.filter(Budget.status == BudgetStatus.LOST).count()
    
    won_sum = query.filter(Budget.status == BudgetStatus.WON).with_entities(
        func.sum(func.coalesce(Budget.surgery_value, Budget.total_amount))
    ).scalar() or 0
    lost_sum = query.filter(Budget.status == BudgetStatus.LOST).with_entities(
        func.sum(func.coalesce(Budget.surgery_value, Budget.total_amount))
    ).scalar() or 0
    
    conversion = (won / total * 100) if total > 0 else 0
    avg_ticket = (won_sum / won) if won > 0 else 0
    
    # Negotiation time real: media dos dias entre created_at e closed_at
    closed_budgets = query.filter(Budget.closed_at.isnot(None)).all()
    if closed_budgets:
        total_days = sum(
            (b.closed_at - b.created_at).total_seconds() / 86400
            for b in closed_budgets
            if b.closed_at and b.created_at
        )
        avg_days = total_days / len(closed_budgets)
    else:
        avg_days = 0.0

    # Overdue: orçamentos abertos há mais de 7 dias sem fechar
    overdue_cutoff = datetime.utcnow() - timedelta(days=7)
    overdue_count = db.query(Budget).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.status.notin_([BudgetStatus.WON, BudgetStatus.LOST]),
        Budget.created_at < overdue_cutoff
    ).count()

    # Avg days per stage (via BudgetStageHistory)
    avg_stage_hours = db.query(func.avg(BudgetStageHistory.duration_hours)).join(
        Budget, BudgetStageHistory.budget_id == Budget.id
    ).filter(
        Budget.organization_id == current_user.organization_id,
        BudgetStageHistory.duration_hours.isnot(None)
    ).scalar() or 0.0
    avg_days_per_stage = float(avg_stage_hours) / 24.0 if avg_stage_hours else 0.0
    
    return {
        "total_budgets": total,
        "won_budgets": won,
        "lost_budgets": lost,
        "conversion_rate": conversion,
        "total_revenue": won_sum,
        "lost_revenue": lost_sum,
        "avg_ticket": avg_ticket,
        "avg_negotiation_days": avg_days,
        "overdue_count": overdue_count,
        "avg_days_per_stage": avg_days_per_stage,
    }

@router.get("/insights")
def get_insights(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
):
    # 1. Lost Revenue this month
    today = datetime.today()
    start_month = datetime(today.year, today.month, 1)
    
    lost_rev = db.query(func.sum(func.coalesce(Budget.surgery_value, Budget.total_amount))).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.status == BudgetStatus.LOST,
        Budget.created_at >= start_month
    ).scalar() or 0
    
    # 2. Top Loss Procedure
    top_loss = db.query(
        Budget.procedure_name, func.count(Budget.id).label("count")
    ).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.status == BudgetStatus.LOST
    ).group_by(Budget.procedure_name).order_by(func.count(Budget.id).desc()).first()
    
    # 3. Stuck Budgets (> 7 days without update/close)
    stuck_date = datetime.utcnow() - timedelta(days=7)
    stuck_count = db.query(Budget).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.status.notin_([BudgetStatus.WON, BudgetStatus.LOST]),
        Budget.created_at < stuck_date
    ).count()

    return {
        "lost_revenue_month": lost_rev,
        "top_loss_procedure": top_loss[0] if top_loss else None,
        "stuck_budgets": stuck_count
    }


@router.get("/trend")
def get_trend(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
):
    """
    Retorna 3 janelas de 30 dias para comparar tendência:
      - Período 1: 61-90 dias atrás
      - Período 2: 31-60 dias atrás
      - Período 3: Últimos 30 dias
    """
    now = datetime.utcnow()

    def _bucket(start: datetime, end: datetime) -> dict:
        q = db.query(Budget).filter(
            Budget.organization_id == current_user.organization_id,
            Budget.created_at >= start,
            Budget.created_at < end,
        )
        total = q.count()
        won   = q.filter(Budget.status == BudgetStatus.WON).count()
        lost  = q.filter(Budget.status == BudgetStatus.LOST).count()
        won_sum  = q.filter(Budget.status == BudgetStatus.WON).with_entities(
            func.sum(func.coalesce(Budget.surgery_value, Budget.total_amount))
        ).scalar() or 0
        lost_sum = q.filter(Budget.status == BudgetStatus.LOST).with_entities(
            func.sum(func.coalesce(Budget.surgery_value, Budget.total_amount))
        ).scalar() or 0
        conv = round(won / total * 100, 1) if total > 0 else 0
        return {
            "receita": round(float(won_sum), 2),
            "receita_perdida": round(float(lost_sum), 2),
            "fechados": won,
            "perdidos": lost,
            "conversao": conv,
        }

    buckets = [
        {"periodo": "61–90 dias", **_bucket(now - timedelta(days=90), now - timedelta(days=60))},
        {"periodo": "31–60 dias", **_bucket(now - timedelta(days=60), now - timedelta(days=30))},
        {"periodo": "Últimos 30 dias", **_bucket(now - timedelta(days=30), now)},
    ]
    return buckets


@router.get("/lead-sources")
def get_lead_sources(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
    days: int = 30,
):
    """Retorna contagem de orçamentos agrupados por origem do paciente (lead_source)."""
    start_date = datetime.utcnow() - timedelta(days=days)

    rows = (
        db.query(
            func.coalesce(Budget.lead_source, "Não informado").label("origem"),
            func.count(Budget.id).label("total"),
        )
        .filter(
            Budget.organization_id == current_user.organization_id,
            Budget.created_at >= start_date,
        )
        .group_by(Budget.lead_source)
        .order_by(func.count(Budget.id).desc())
        .all()
    )

    return [{"origem": r.origem, "total": r.total} for r in rows]


@router.get("/lost-reasons")
def get_lost_reasons(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
    days: int = 30,
):
    """Retorna contagem de orçamentos perdidos agrupados por motivo."""
    start_date = datetime.utcnow() - timedelta(days=days)

    rows = (
        db.query(
            func.coalesce(Budget.lost_reason, "Não informado").label("motivo"),
            func.count(Budget.id).label("total"),
        )
        .filter(
            Budget.organization_id == current_user.organization_id,
            Budget.status == BudgetStatus.LOST,
            Budget.created_at >= start_date,
        )
        .group_by(Budget.lost_reason)
        .order_by(func.count(Budget.id).desc())
        .all()
    )

    return [{"motivo": r.motivo, "total": r.total} for r in rows]
