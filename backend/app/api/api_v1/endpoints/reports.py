from typing import Any
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session
from sqlalchemy import func, case

from app.api.deps import get_db, get_current_user
from app.models.models import Budget, BudgetStatus, BudgetOption
from app.schemas import schemas
from app.services import report_service

router = APIRouter()


def _date_range(period: str):
    now = datetime.utcnow()
    if period == "monthly":
        start = datetime(now.year, now.month, 1)
        end = now
    elif period == "quarterly":
        q = (now.month - 1) // 3
        start = datetime(now.year, q * 3 + 1, 1)
        end = now
    elif period == "yearly":
        start = datetime(now.year, 1, 1)
        end = now
    else:
        start = now - timedelta(days=30)
        end = now
    return start, end


@router.get("/summary", response_model=schemas.ReportsSummaryResponse)
def summary(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    period: str = Query("monthly", pattern="^(monthly|quarterly|yearly|custom)$"),
    start: datetime | None = None,
    end: datetime | None = None,
    doctor_id: int | None = None,
    pipeline_id: int | None = None,
) -> Any:
    if period == "custom" and start and end:
        start_date, end_date = start, end
    else:
        start_date, end_date = _date_range(period)

    q = db.query(Budget).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.created_at >= start_date,
        Budget.created_at <= end_date,
    )
    if doctor_id:
        q = q.filter(Budget.doctor_id == doctor_id)
    if pipeline_id:
        q = q.filter(Budget.pipeline_id == pipeline_id)

    total = q.count()
    won = q.filter(Budget.status == BudgetStatus.WON).count()
    lost = q.filter(Budget.status == BudgetStatus.LOST).count()

    won_sum = q.filter(Budget.status == BudgetStatus.WON).with_entities(func.sum(func.coalesce(Budget.surgery_value, Budget.total_amount))).scalar() or 0
    lost_sum = q.filter(Budget.status == BudgetStatus.LOST).with_entities(func.sum(func.coalesce(Budget.surgery_value, Budget.total_amount))).scalar() or 0

    conversion = (won / total * 100) if total > 0 else 0
    avg_ticket = (won_sum / won) if won > 0 else 0

    return {
        "total_leads": total,
        "leads_period": total,
        "won": won,
        "lost": lost,
        "conversion_rate": conversion,
        "total_revenue": won_sum,
        "lost_revenue": lost_sum,
        "avg_ticket": avg_ticket,
    }


@router.get("/conversion", response_model=schemas.ReportsConversionResponse)
def conversion(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    period: str = Query("monthly", pattern="^(monthly|quarterly|yearly|custom)$"),
    start: datetime | None = None,
    end: datetime | None = None,
) -> Any:
    if period == "custom" and start and end:
        start_date, end_date = start, end
    else:
        start_date, end_date = _date_range(period)

    q = db.query(Budget).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.created_at >= start_date,
        Budget.created_at <= end_date,
    )

    # by_stage, by_doctor, by_hospital are placeholders; refine in report_service
    by_stage = []
    by_doctor = []
    by_hospital = []

    return {
        "by_stage": by_stage,
        "by_doctor": by_doctor,
        "by_hospital": by_hospital,
    }


@router.get("/revenue", response_model=schemas.ReportsRevenueResponse)
def revenue(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> Any:
    # Placeholder; replace with materialized views or grouped queries
    return {"monthly": [], "quarterly": [], "yearly": []}


@router.get("/performance", response_model=schemas.ReportsPerformanceResponse)
def performance(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> Any:
    # Placeholder for avg_negotiation_days, avg_days_per_stage, overdue_count
    return {"avg_negotiation_days": 0.0, "avg_days_per_stage": 0.0, "overdue_count": 0}


@router.get("/export")
def export_report(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    period: str = Query("monthly", pattern="^(monthly|quarterly|yearly|custom)$"),
    fmt: str = Query("csv", pattern="^(csv|xlsx)$"),
) -> Response:
    start_date, end_date = _date_range(period)
    q = db.query(Budget).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.created_at >= start_date,
        Budget.created_at <= end_date,
    )
    rows = [
        {
            "id": b.id,
            "patient": b.patient_name,
            "procedure": b.procedure_name,
            "status": b.status,
            "total": float(b.total_amount or 0),
            "created_at": b.created_at,
        }
        for b in q.all()
    ]
    if fmt == "xlsx":
        data = report_service.to_excel_bytes(rows)
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=report.xlsx"},
        )

    data = report_service.to_csv_bytes(rows)
    return Response(
        content=data,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=report.csv"},
    )
