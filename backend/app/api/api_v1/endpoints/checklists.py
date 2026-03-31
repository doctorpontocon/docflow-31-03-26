from typing import List, Any
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user
from app.models.models import (
    User,
    Budget,
    SurgeryChecklist,
    ChecklistItem,
    DealChecklistStatus,
)
from app.schemas import schemas

router = APIRouter()


def _require_admin(current_user: User) -> None:
    if str(current_user.role).lower() not in ("admin", "userrole.admin"):
        raise HTTPException(status_code=403, detail="Admin only")


@router.get("/", response_model=List[schemas.SurgeryChecklistResponse])
def list_checklists(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    return (
        db.query(SurgeryChecklist)
        .filter(SurgeryChecklist.organization_id == current_user.organization_id)
        .order_by(SurgeryChecklist.created_at.desc())
        .all()
    )


@router.post("/", response_model=schemas.SurgeryChecklistResponse, status_code=201)
def create_checklist(
    checklist_in: schemas.SurgeryChecklistCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    checklist = SurgeryChecklist(**checklist_in.model_dump(), organization_id=current_user.organization_id)
    db.add(checklist)
    db.commit()
    db.refresh(checklist)
    return checklist


@router.put("/{checklist_id}", response_model=schemas.SurgeryChecklistResponse)
def update_checklist(
    checklist_id: int,
    checklist_in: schemas.SurgeryChecklistUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    checklist = db.query(SurgeryChecklist).filter(
        SurgeryChecklist.id == checklist_id,
        SurgeryChecklist.organization_id == current_user.organization_id,
    ).first()
    if not checklist:
        raise HTTPException(status_code=404, detail="Checklist not found")
    for field, value in checklist_in.model_dump(exclude_unset=True).items():
        setattr(checklist, field, value)
    db.commit()
    db.refresh(checklist)
    return checklist


@router.delete("/{checklist_id}", status_code=204)
def delete_checklist(
    checklist_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    _require_admin(current_user)
    checklist = db.query(SurgeryChecklist).filter(
        SurgeryChecklist.id == checklist_id,
        SurgeryChecklist.organization_id == current_user.organization_id,
    ).first()
    if not checklist:
        raise HTTPException(status_code=404, detail="Checklist not found")
    db.delete(checklist)
    db.commit()


@router.get("/{checklist_id}/items", response_model=List[schemas.ChecklistItemResponse])
def list_items(
    checklist_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    return (
        db.query(ChecklistItem)
        .filter(
            ChecklistItem.checklist_id == checklist_id,
            ChecklistItem.organization_id == current_user.organization_id,
        )
        .order_by(ChecklistItem.sort_order)
        .all()
    )


@router.post("/{checklist_id}/items", response_model=schemas.ChecklistItemResponse, status_code=201)
def create_item(
    checklist_id: int,
    item_in: schemas.ChecklistItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    if checklist_id != item_in.checklist_id:
        raise HTTPException(status_code=400, detail="checklist_id mismatch")
    item = ChecklistItem(**item_in.model_dump(), organization_id=current_user.organization_id)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{checklist_id}/items/{item_id}", response_model=schemas.ChecklistItemResponse)
def update_item(
    checklist_id: int,
    item_id: int,
    item_in: schemas.ChecklistItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _require_admin(current_user)
    item = db.query(ChecklistItem).filter(
        ChecklistItem.id == item_id,
        ChecklistItem.checklist_id == checklist_id,
        ChecklistItem.organization_id == current_user.organization_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    for field, value in item_in.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{checklist_id}/items/{item_id}", status_code=204)
def delete_item(
    checklist_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    _require_admin(current_user)
    item = db.query(ChecklistItem).filter(
        ChecklistItem.id == item_id,
        ChecklistItem.checklist_id == checklist_id,
        ChecklistItem.organization_id == current_user.organization_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    db.delete(item)
    db.commit()


@router.post("/budgets/{budget_id}/assign/{checklist_id}", response_model=schemas.BudgetResponse)
def assign_to_budget(
    budget_id: int,
    checklist_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    budget = db.query(Budget).filter(
        Budget.id == budget_id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    checklist = db.query(SurgeryChecklist).filter(
        SurgeryChecklist.id == checklist_id,
        SurgeryChecklist.organization_id == current_user.organization_id,
    ).first()
    if not checklist:
        raise HTTPException(status_code=404, detail="Checklist not found")
    budget.checklist_id = checklist.id
    db.commit()
    db.refresh(budget)
    return budget


@router.get("/budgets/{budget_id}/status", response_model=List[schemas.DealChecklistStatusResponse])
def list_status(
    budget_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    budget = db.query(Budget).filter(
        Budget.id == budget_id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    return (
        db.query(DealChecklistStatus)
        .filter(DealChecklistStatus.budget_id == budget_id)
        .all()
    )


@router.patch("/budgets/{budget_id}/status/{item_id}", response_model=schemas.DealChecklistStatusResponse)
def toggle_item(
    budget_id: int,
    item_id: int,
    done: bool = True,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    budget = db.query(Budget).filter(
        Budget.id == budget_id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")

    item = db.query(ChecklistItem).filter(
        ChecklistItem.id == item_id,
        ChecklistItem.organization_id == current_user.organization_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    status = db.query(DealChecklistStatus).filter(
        DealChecklistStatus.budget_id == budget_id,
        DealChecklistStatus.checklist_item_id == item_id,
    ).first()

    if not status:
        status = DealChecklistStatus(
            budget_id=budget_id,
            checklist_item_id=item_id,
            done=done,
            done_at=datetime.utcnow() if done else None,
            done_by_user_id=current_user.id,
        )
        db.add(status)
    else:
        status.done = done
        status.done_at = datetime.utcnow() if done else None
        status.done_by_user_id = current_user.id

    db.commit()
    db.refresh(status)
    return status
