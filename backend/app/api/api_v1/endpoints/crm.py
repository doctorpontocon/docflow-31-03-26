from typing import List, Any
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime

from ....api import deps
from ....models.models import User, Budget, BudgetStatus, CrmStage, BudgetStageHistory, CrmTask, CrmNote
from ....schemas import schemas

router = APIRouter()


def _require_admin(current_user: User) -> None:
    if str(current_user.role).lower() not in ("admin", "userrole.admin"):
        raise HTTPException(status_code=403, detail="Apenas admins podem gerenciar etapas.")


def _seed_default_stages(db: Session, organization_id: int) -> None:
    existing = db.query(CrmStage).filter(CrmStage.organization_id == organization_id).count()
    if existing > 0:
        return
    defaults = [
        CrmStage(organization_id=organization_id, name="Novo Lead",        order=0, sla_hours=24),
        CrmStage(organization_id=organization_id, name="Proposta Enviada", order=1, sla_hours=48),
        CrmStage(organization_id=organization_id, name="Negociando",       order=2, sla_hours=72),
        CrmStage(organization_id=organization_id, name="Aguardando",       order=3, sla_hours=96),
        CrmStage(organization_id=organization_id, name="Fechado",          order=4, sla_hours=999, is_won=True),
        CrmStage(organization_id=organization_id, name="Perdido",          order=5, sla_hours=999, is_lost=True),
    ]
    db.add_all(defaults)
    db.commit()


@router.get("/stages", response_model=List[schemas.CrmStageResponse])
def list_stages(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    _seed_default_stages(db, current_user.organization_id)
    return (
        db.query(CrmStage)
        .filter(CrmStage.organization_id == current_user.organization_id)
        .order_by(CrmStage.order)
        .all()
    )


@router.post("/stages", response_model=schemas.CrmStageResponse, status_code=201)
def create_stage(
    stage_in: schemas.CrmStageCreate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    _require_admin(current_user)
    stage = CrmStage(**stage_in.model_dump(), organization_id=current_user.organization_id)
    db.add(stage)
    db.commit()
    db.refresh(stage)
    return stage


@router.put("/stages/{stage_id}", response_model=schemas.CrmStageResponse)
def update_stage(
    stage_id: int,
    stage_in: schemas.CrmStageUpdate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    _require_admin(current_user)
    stage = db.query(CrmStage).filter(
        CrmStage.id == stage_id,
        CrmStage.organization_id == current_user.organization_id,
    ).first()
    if not stage:
        raise HTTPException(status_code=404, detail="Stage not found")
    for field, value in stage_in.model_dump(exclude_unset=True).items():
        setattr(stage, field, value)
    db.commit()
    db.refresh(stage)
    return stage


@router.delete("/stages/{stage_id}", status_code=204)
def delete_stage(
    stage_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> None:
    _require_admin(current_user)
    stage = db.query(CrmStage).filter(
        CrmStage.id == stage_id,
        CrmStage.organization_id == current_user.organization_id,
    ).first()
    if not stage:
        raise HTTPException(status_code=404, detail="Stage not found")
    budget_count = db.query(Budget).filter(Budget.stage_id == stage_id).count()
    if budget_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Etapa possui {budget_count} orçamento(s). Mova-os antes de excluir."
        )
    db.delete(stage)
    db.commit()


@router.patch("/budgets/{budget_id}/stage", response_model=schemas.BudgetResponse)
def move_budget_stage(
    budget_id: int,
    move: schemas.BudgetStageMoveRequest,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(
        Budget.id == budget_id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")

    new_stage = db.query(CrmStage).filter(
        CrmStage.id == move.stage_id,
        CrmStage.organization_id == current_user.organization_id,
    ).first()
    if not new_stage:
        raise HTTPException(status_code=404, detail="Stage not found")

    now = datetime.utcnow()

    # Fecha histórico anterior
    prev_history = (
        db.query(BudgetStageHistory)
        .filter(
            BudgetStageHistory.budget_id == budget_id,
            BudgetStageHistory.left_at.is_(None),
        )
        .first()
    )
    if prev_history:
        prev_history.left_at = now
        if prev_history.entered_at:
            hours = (now - prev_history.entered_at).total_seconds() / 3600
            prev_history.duration_hours = round(hours, 2)

    new_history = BudgetStageHistory(
        budget_id=budget_id,
        stage_id=move.stage_id,
        entered_at=now,
    )
    db.add(new_history)

    budget.stage_id = move.stage_id
    budget.stage_entered_at = now

    if new_stage.is_won:
        budget.status = BudgetStatus.WON
        if not budget.closed_at:
            budget.closed_at = now
    if new_stage.is_lost:
        budget.status = BudgetStatus.LOST
        if move.lost_reason:
            budget.lost_reason = move.lost_reason
        if move.lost_reason_details:
            budget.lost_reason_details = move.lost_reason_details
        if not budget.closed_at:
            budget.closed_at = now

    db.commit()
    db.refresh(budget)
    return budget


@router.get("/overdue", response_model=List[schemas.OverdueBudgetResponse])
def list_overdue(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    active_budgets = (
        db.query(Budget, CrmStage)
        .join(CrmStage, Budget.stage_id == CrmStage.id)
        .filter(
            Budget.organization_id == current_user.organization_id,
            Budget.status.notin_([BudgetStatus.WON, BudgetStatus.LOST]),
            Budget.stage_entered_at.isnot(None),
            CrmStage.sla_hours.isnot(None),
        )
        .all()
    )

    now = datetime.utcnow()
    result = []
    for budget, stage in active_budgets:
        if not stage.sla_hours:
            continue
        hours_in = (now - budget.stage_entered_at).total_seconds() / 3600
        if hours_in > stage.sla_hours:
            result.append(schemas.OverdueBudgetResponse(
                id=budget.id,
                patient_name=budget.patient_name,
                procedure_name=budget.procedure_name or "",
                total_amount=budget.total_amount,
                stage_id=stage.id,
                stage_name=stage.name,
                stage_entered_at=budget.stage_entered_at,
                hours_in_stage=round(hours_in, 1),
                sla_hours=stage.sla_hours,
                overdue_since_hours=round(hours_in - stage.sla_hours, 1),
            ))

    result.sort(key=lambda x: x.overdue_since_hours, reverse=True)
    return result


# ---- Tasks ----

@router.get("/budgets/{budget_id}/tasks", response_model=List[schemas.CrmTaskResponse])
def list_tasks(
    budget_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == budget_id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    return db.query(CrmTask).filter(CrmTask.budget_id == budget_id).order_by(CrmTask.created_at).all()


@router.post("/budgets/{budget_id}/tasks", response_model=schemas.CrmTaskResponse, status_code=201)
def create_task(
    budget_id: int,
    task_in: schemas.CrmTaskCreate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == budget_id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    task = CrmTask(
        budget_id=budget_id,
        organization_id=current_user.organization_id,
        title=task_in.title,
        due_date=task_in.due_date,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@router.patch("/tasks/{task_id}", response_model=schemas.CrmTaskResponse)
def toggle_task(
    task_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    task = db.query(CrmTask).filter(
        CrmTask.id == task_id,
        CrmTask.organization_id == current_user.organization_id,
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    task.done = not task.done
    db.commit()
    db.refresh(task)
    return task


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(
    task_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> None:
    task = db.query(CrmTask).filter(
        CrmTask.id == task_id,
        CrmTask.organization_id == current_user.organization_id,
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    db.delete(task)
    db.commit()


# ---- Notes / Timeline ----

@router.get("/budgets/{budget_id}/notes", response_model=List[schemas.CrmNoteResponse])
def list_notes(
    budget_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == budget_id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    return db.query(CrmNote).filter(CrmNote.budget_id == budget_id).order_by(CrmNote.created_at.desc()).all()


@router.post("/budgets/{budget_id}/notes", response_model=schemas.CrmNoteResponse, status_code=201)
def create_note(
    budget_id: int,
    note_in: schemas.CrmNoteCreate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == budget_id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    note = CrmNote(
        budget_id=budget_id,
        organization_id=current_user.organization_id,
        text=note_in.text,
        note_type=note_in.note_type,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@router.delete("/notes/{note_id}", status_code=204)
def delete_note(
    note_id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> None:
    note = db.query(CrmNote).filter(
        CrmNote.id == note_id,
        CrmNote.organization_id == current_user.organization_id,
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    db.delete(note)
    db.commit()
