from typing import List, Any
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user
from app.models.models import (
    User,
    Budget,
    BudgetStatus,
    Pipeline,
    PipelineStage,
    DealStageHistory,
    DealChecklistStatus,
    ChecklistItem,
)
from app.schemas import schemas

router = APIRouter()


def _require_admin(current_user: User) -> None:
    if str(current_user.role).lower() not in ("admin", "userrole.admin"):
        raise HTTPException(status_code=403, detail="Admin only")


def _seed_default_pipeline(db: Session, organization_id: int) -> Pipeline:
    pipeline = (
        db.query(Pipeline)
        .filter(Pipeline.organization_id == organization_id, Pipeline.is_default.is_(True))
        .first()
    )
    if pipeline:
        return pipeline

    pipeline = Pipeline(
        organization_id=organization_id,
        name="Funil Padrao",
        is_default=True,
    )
    db.add(pipeline)
    db.flush()

    stages = [
        PipelineStage(
            organization_id=organization_id,
            pipeline_id=pipeline.id,
            name="Leads",
            order=0,
            sla_hours=24,
            color="#22c55e",
        ),
        PipelineStage(
            organization_id=organization_id,
            pipeline_id=pipeline.id,
            name="Contato Feito",
            order=1,
            sla_hours=48,
            color="#3b82f6",
        ),
        PipelineStage(
            organization_id=organization_id,
            pipeline_id=pipeline.id,
            name="Orçamento Enviado",
            order=2,
            sla_hours=72,
            color="#f59e0b",
        ),
        PipelineStage(
            organization_id=organization_id,
            pipeline_id=pipeline.id,
            name="Fechou",
            order=3,
            sla_hours=999,
            is_won=True,
            color="#16a34a",
        ),
        PipelineStage(
            organization_id=organization_id,
            pipeline_id=pipeline.id,
            name="Não Fechou",
            order=4,
            sla_hours=999,
            is_lost=True,
            color="#ef4444",
        ),
    ]
    db.add_all(stages)
    db.commit()
    db.refresh(pipeline)
    return pipeline


@router.get("/", response_model=List[schemas.PipelineResponse])
def list_pipelines(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _seed_default_pipeline(db, current_user.organization_id)
    return (
        db.query(Pipeline)
        .filter(Pipeline.organization_id == current_user.organization_id)
        .order_by(Pipeline.created_at)
        .all()
    )


@router.post("/", response_model=schemas.PipelineResponse, status_code=201)
def create_pipeline(
    pipeline_in: schemas.PipelineCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    pipeline = Pipeline(**pipeline_in.model_dump(), organization_id=current_user.organization_id)
    db.add(pipeline)
    db.commit()
    db.refresh(pipeline)
    return pipeline


@router.put("/{pipeline_id}", response_model=schemas.PipelineResponse)
def update_pipeline(
    pipeline_id: int,
    pipeline_in: schemas.PipelineUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    pipeline = db.query(Pipeline).filter(
        Pipeline.id == pipeline_id,
        Pipeline.organization_id == current_user.organization_id,
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    for field, value in pipeline_in.model_dump(exclude_unset=True).items():
        setattr(pipeline, field, value)
    db.commit()
    db.refresh(pipeline)
    return pipeline


@router.delete("/{pipeline_id}", status_code=204)
def delete_pipeline(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    _require_admin(current_user)
    pipeline = db.query(Pipeline).filter(
        Pipeline.id == pipeline_id,
        Pipeline.organization_id == current_user.organization_id,
    ).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")
    if db.query(Budget).filter(Budget.pipeline_id == pipeline_id).count() > 0:
        raise HTTPException(status_code=409, detail="Pipeline has deals")
    db.delete(pipeline)
    db.commit()


@router.get("/{pipeline_id}/stages", response_model=List[schemas.PipelineStageResponse])
def list_stages(
    pipeline_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _seed_default_pipeline(db, current_user.organization_id)
    return (
        db.query(PipelineStage)
        .filter(
            PipelineStage.pipeline_id == pipeline_id,
            PipelineStage.organization_id == current_user.organization_id,
        )
        .order_by(PipelineStage.order)
        .all()
    )


@router.post("/{pipeline_id}/stages", response_model=schemas.PipelineStageResponse, status_code=201)
def create_stage(
    pipeline_id: int,
    stage_in: schemas.PipelineStageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    if pipeline_id != stage_in.pipeline_id:
        raise HTTPException(status_code=400, detail="pipeline_id mismatch")
    stage = PipelineStage(**stage_in.model_dump(), organization_id=current_user.organization_id)
    db.add(stage)
    db.commit()
    db.refresh(stage)
    return stage


@router.put("/{pipeline_id}/stages/{stage_id}", response_model=schemas.PipelineStageResponse)
def update_stage(
    pipeline_id: int,
    stage_id: int,
    stage_in: schemas.PipelineStageUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    stage = db.query(PipelineStage).filter(
        PipelineStage.id == stage_id,
        PipelineStage.pipeline_id == pipeline_id,
        PipelineStage.organization_id == current_user.organization_id,
    ).first()
    if not stage:
        raise HTTPException(status_code=404, detail="Stage not found")
    for field, value in stage_in.model_dump(exclude_unset=True).items():
        setattr(stage, field, value)
    db.commit()
    db.refresh(stage)
    return stage


@router.delete("/{pipeline_id}/stages/{stage_id}", status_code=204)
def delete_stage(
    pipeline_id: int,
    stage_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    _require_admin(current_user)
    stage = db.query(PipelineStage).filter(
        PipelineStage.id == stage_id,
        PipelineStage.pipeline_id == pipeline_id,
        PipelineStage.organization_id == current_user.organization_id,
    ).first()
    if not stage:
        raise HTTPException(status_code=404, detail="Stage not found")
    if db.query(Budget).filter(Budget.pipeline_stage_id == stage_id).count() > 0:
        raise HTTPException(status_code=409, detail="Stage has deals")
    db.delete(stage)
    db.commit()


@router.patch("/budgets/{budget_id}/stage", response_model=schemas.BudgetResponse)
def move_budget_stage(
    budget_id: int,
    move: schemas.BudgetStageMoveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    budget = db.query(Budget).filter(
        Budget.id == budget_id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")

    stage = db.query(PipelineStage).filter(
        PipelineStage.id == move.stage_id,
        PipelineStage.organization_id == current_user.organization_id,
    ).first()
    if not stage:
        raise HTTPException(status_code=404, detail="Stage not found")

    # Checklist enforcement
    if stage.requires_checklist_complete:
        required_items = (
            db.query(ChecklistItem)
            .filter(ChecklistItem.checklist_id == budget.checklist_id)
            .filter(ChecklistItem.is_required.is_(True))
            .all()
        )
        if required_items:
            done_ids = set(
                s.checklist_item_id
                for s in db.query(DealChecklistStatus)
                .filter(DealChecklistStatus.budget_id == budget.id)
                .filter(DealChecklistStatus.done.is_(True))
                .all()
            )
            missing = [i.id for i in required_items if i.id not in done_ids]
            if missing:
                raise HTTPException(status_code=409, detail="Checklist incomplete")

    # Loss reason enforcement
    if stage.is_lost and not move.lost_reason:
        raise HTTPException(status_code=400, detail="lost_reason required")

    now = datetime.utcnow()

    prev = (
        db.query(DealStageHistory)
        .filter(DealStageHistory.budget_id == budget.id, DealStageHistory.left_at.is_(None))
        .first()
    )
    if prev:
        prev.left_at = now
        if prev.entered_at:
            hours = (now - prev.entered_at).total_seconds() / 3600
            prev.duration_hours = round(hours, 2)

    db.add(DealStageHistory(
        budget_id=budget.id,
        pipeline_id=stage.pipeline_id,
        stage_id=stage.id,
        entered_at=now,
    ))

    budget.pipeline_id = stage.pipeline_id
    budget.pipeline_stage_id = stage.id

    if stage.is_won:
        budget.status = BudgetStatus.WON
        if not budget.closed_at:
            budget.closed_at = now
    elif stage.is_lost:
        budget.status = BudgetStatus.LOST
        if move.lost_reason:
            budget.lost_reason = move.lost_reason
        if move.lost_reason_details:
            budget.lost_reason_details = move.lost_reason_details
        if not budget.closed_at:
            budget.closed_at = now
    else:
        # Retorno manual de WON/LOST para estágio regular
        budget.status = BudgetStatus.NEW
        budget.closed_at = None
        budget.lost_reason = None
        budget.lost_reason_details = None

    db.commit()
    db.refresh(budget)
    return budget
