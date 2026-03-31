from typing import List, Optional, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import datetime, timedelta

from ....api import deps
from ....models.models import User, Budget, BudgetStatus, SurgeryEvent
from ....schemas import schemas

router = APIRouter()


@router.get("/check", response_model=dict)
def check_availability(
    scheduled_at: str,
    duration_minutes: int = Query(60),
    exclude_event_id: Optional[int] = None,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """Verifica se há conflito de horário para uma cirurgia."""
    try:
        dt = datetime.fromisoformat(scheduled_at.replace("Z", "+00:00"))
        # Remove timezone para comparar com SQLite (UTC naive)
        dt_naive = dt.replace(tzinfo=None)
    except ValueError:
        raise HTTPException(status_code=400, detail="Formato de data inválido.")

    dt_end = dt_naive + timedelta(minutes=duration_minutes)

    query = db.query(SurgeryEvent).filter(
        SurgeryEvent.organization_id == current_user.organization_id,
        SurgeryEvent.scheduled_at < dt_end,
        SurgeryEvent.scheduled_at + timedelta(minutes=60) > dt_naive,
    )
    if exclude_event_id:
        query = query.filter(SurgeryEvent.id != exclude_event_id)

    conflict = query.first()
    if conflict:
        fmt = conflict.scheduled_at.strftime("%d/%m/%Y às %H:%M")
        return {
            "available": False,
            "conflict_title": conflict.title,
            "conflict_at": fmt,
        }
    return {"available": True}


@router.get("/events", response_model=List[schemas.SurgeryEventResponse])
def list_events(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
) -> Any:
    query = db.query(SurgeryEvent).filter(
        SurgeryEvent.organization_id == current_user.organization_id,
        SurgeryEvent.is_archived == False,
    )
    if from_date:
        try:
            dt_from = datetime.fromisoformat(from_date)
            query = query.filter(SurgeryEvent.scheduled_at >= dt_from)
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato de data inválido. Use YYYY-MM-DD")
    if to_date:
        try:
            dt_to = datetime.fromisoformat(to_date + "T23:59:59")
            query = query.filter(SurgeryEvent.scheduled_at <= dt_to)
        except ValueError:
            raise HTTPException(status_code=400, detail="Formato de data inválido. Use YYYY-MM-DD")

    return query.order_by(SurgeryEvent.scheduled_at).all()


@router.post("/events", response_model=schemas.SurgeryEventResponse, status_code=201)
def create_event(
    event_in: schemas.SurgeryEventCreate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    if event_in.budget_id:
        budget = db.query(Budget).filter(
            Budget.id == event_in.budget_id,
            Budget.organization_id == current_user.organization_id,
        ).first()
        if not budget:
            raise HTTPException(status_code=404, detail="Orçamento não encontrado.")

    event = SurgeryEvent(
        **event_in.model_dump(),
        organization_id=current_user.organization_id,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.patch("/events/{event_id}", response_model=schemas.SurgeryEventResponse)
def update_event(
    event_id: int,
    event_in: schemas.SurgeryEventUpdate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    event = db.query(SurgeryEvent).filter(
        SurgeryEvent.id == event_id,
        SurgeryEvent.organization_id == current_user.organization_id,
    ).first()
    if not event:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")

    for field, value in event_in.model_dump(exclude_unset=True).items():
        setattr(event, field, value)
    db.commit()
    db.refresh(event)
    return event


@router.delete("/events/{event_id}", status_code=204)
def delete_event(
    event_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> None:
    event = db.query(SurgeryEvent).filter(
        SurgeryEvent.id == event_id,
        SurgeryEvent.organization_id == current_user.organization_id,
    ).first()
    if not event:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")
    db.delete(event)
    db.commit()


@router.patch("/events/{event_id}/archive", response_model=dict)
def archive_event(
    event_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    event = db.query(SurgeryEvent).filter(
        SurgeryEvent.id == event_id,
        SurgeryEvent.organization_id == current_user.organization_id,
    ).first()
    if not event:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")
    event.is_archived = True
    if event.budget_id:
        budget = db.query(Budget).filter(
            Budget.id == event.budget_id,
            Budget.organization_id == current_user.organization_id,
        ).first()
        if budget:
            budget.is_archived = True
    db.commit()
    return {"ok": True}


@router.patch("/events/{event_id}/unarchive", response_model=dict)
def unarchive_event(
    event_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    event = db.query(SurgeryEvent).filter(
        SurgeryEvent.id == event_id,
        SurgeryEvent.organization_id == current_user.organization_id,
    ).first()
    if not event:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")
    event.is_archived = False
    if event.budget_id:
        budget = db.query(Budget).filter(
            Budget.id == event.budget_id,
            Budget.organization_id == current_user.organization_id,
        ).first()
        if budget:
            budget.is_archived = False
    db.commit()
    return {"ok": True}


@router.get("/followups", response_model=List[schemas.SurgeryEventResponse])
def list_followup_events(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """Lista todos os eventos de retorno pós-operatório."""
    return (
        db.query(SurgeryEvent)
        .filter(
            SurgeryEvent.organization_id == current_user.organization_id,
            SurgeryEvent.event_type == "followup",
            SurgeryEvent.is_archived == False,
        )
        .order_by(SurgeryEvent.scheduled_at)
        .all()
    )
