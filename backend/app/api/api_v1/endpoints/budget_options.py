"""
Endpoint: /budgets/{budget_id}/options  e  /budgets/{budget_id}/options/{option_id}/items
"""
from typing import List
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user
from app.models.models import Budget, BudgetOption, BudgetItem
from app.schemas.schemas import (
    BudgetOptionCreate, BudgetOptionUpdate, BudgetOptionResponse,
    BudgetItemCreate, BudgetItemUpdate, BudgetItemResponse,
)

router = APIRouter()


def _get_budget(budget_id: int, org_id: int, db: Session) -> Budget:
    budget = db.query(Budget).filter(
        Budget.id == budget_id,
        Budget.organization_id == org_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Orçamento não encontrado")
    return budget


def _get_option(option_id: int, budget_id: int, org_id: int, db: Session) -> BudgetOption:
    opt = db.query(BudgetOption).filter(
        BudgetOption.id == option_id,
        BudgetOption.budget_id == budget_id,
        BudgetOption.organization_id == org_id,
    ).first()
    if not opt:
        raise HTTPException(status_code=404, detail="Opção não encontrada")
    return opt


def _recalculate_option_total(option: BudgetOption, db: Session):
    total = sum(
        (item.amount or Decimal("0")) for item in option.items if item.amount is not None
    )
    option.total_amount = total
    db.add(option)


# ── OPTIONS ──────────────────────────────────────────────────────────────────

@router.get("/{budget_id}/options", response_model=List[BudgetOptionResponse])
def list_options(
    budget_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    _get_budget(budget_id, current_user.organization_id, db)
    return (
        db.query(BudgetOption)
        .filter(
            BudgetOption.budget_id == budget_id,
            BudgetOption.organization_id == current_user.organization_id,
        )
        .order_by(BudgetOption.created_at)
        .all()
    )


@router.post("/{budget_id}/options", response_model=BudgetOptionResponse, status_code=201)
def create_option(
    budget_id: int,
    option_in: BudgetOptionCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    _get_budget(budget_id, current_user.organization_id, db)
    option = BudgetOption(
        organization_id=current_user.organization_id,
        budget_id=budget_id,
        **option_in.model_dump(),
    )
    db.add(option)
    db.commit()
    db.refresh(option)
    return option


@router.patch("/{budget_id}/options/{option_id}", response_model=BudgetOptionResponse)
def update_option(
    budget_id: int,
    option_id: int,
    option_in: BudgetOptionUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Se is_selected=True, desmarca todas as outras opções do mesmo orçamento."""
    option = _get_option(option_id, budget_id, current_user.organization_id, db)
    update_data = option_in.model_dump(exclude_unset=True)

    if update_data.get("is_selected") is True:
        db.query(BudgetOption).filter(
            BudgetOption.budget_id == budget_id,
            BudgetOption.organization_id == current_user.organization_id,
            BudgetOption.id != option_id,
        ).update({"is_selected": False})

    for field, value in update_data.items():
        setattr(option, field, value)

    db.commit()
    db.refresh(option)
    return option


@router.delete("/{budget_id}/options/{option_id}", status_code=204)
def delete_option(
    budget_id: int,
    option_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    option = _get_option(option_id, budget_id, current_user.organization_id, db)
    db.delete(option)
    db.commit()


# ── ITEMS ─────────────────────────────────────────────────────────────────────

@router.get("/{budget_id}/options/{option_id}/items", response_model=List[BudgetItemResponse])
def list_items(
    budget_id: int,
    option_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    option = _get_option(option_id, budget_id, current_user.organization_id, db)
    return option.items


@router.post(
    "/{budget_id}/options/{option_id}/items",
    response_model=BudgetItemResponse,
    status_code=201,
)
def create_item(
    budget_id: int,
    option_id: int,
    item_in: BudgetItemCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    option = _get_option(option_id, budget_id, current_user.organization_id, db)
    item = BudgetItem(
        organization_id=current_user.organization_id,
        option_id=option_id,
        **item_in.model_dump(),
    )
    db.add(item)
    db.flush()
    _recalculate_option_total(option, db)
    db.commit()
    db.refresh(item)
    return item


@router.patch(
    "/{budget_id}/options/{option_id}/items/{item_id}",
    response_model=BudgetItemResponse,
)
def update_item(
    budget_id: int,
    option_id: int,
    item_id: int,
    item_in: BudgetItemUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    option = _get_option(option_id, budget_id, current_user.organization_id, db)
    item = db.query(BudgetItem).filter(
        BudgetItem.id == item_id,
        BudgetItem.option_id == option_id,
        BudgetItem.organization_id == current_user.organization_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")

    for field, value in item_in.model_dump(exclude_unset=True).items():
        setattr(item, field, value)

    db.flush()
    _recalculate_option_total(option, db)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{budget_id}/options/{option_id}/items/{item_id}", status_code=204)
def delete_item(
    budget_id: int,
    option_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    option = _get_option(option_id, budget_id, current_user.organization_id, db)
    item = db.query(BudgetItem).filter(
        BudgetItem.id == item_id,
        BudgetItem.option_id == option_id,
        BudgetItem.organization_id == current_user.organization_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    db.delete(item)
    db.flush()
    _recalculate_option_total(option, db)
    db.commit()
