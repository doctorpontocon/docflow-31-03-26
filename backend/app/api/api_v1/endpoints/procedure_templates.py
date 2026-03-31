"""
Endpoint: /procedure-templates
CRUD de templates de procedimento + endpoint /apply para clonar itens em uma BudgetOption.
"""
from typing import List
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user
from app.models.models import ProcedureTemplate, ProcedureTemplateItem, BudgetOption, BudgetItem
from app.schemas.schemas import (
    ProcedureTemplateCreate, ProcedureTemplateUpdate, ProcedureTemplateResponse,
    ProcedureTemplateItemCreate, ProcedureTemplateItemResponse,
    ApplyTemplateRequest,
)

router = APIRouter()


@router.get("/", response_model=List[ProcedureTemplateResponse])
def list_templates(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return (
        db.query(ProcedureTemplate)
        .filter(ProcedureTemplate.organization_id == current_user.organization_id)
        .order_by(ProcedureTemplate.name)
        .all()
    )


@router.post("/", response_model=ProcedureTemplateResponse, status_code=201)
def create_template(
    template_in: ProcedureTemplateCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    template = ProcedureTemplate(
        organization_id=current_user.organization_id,
        **template_in.model_dump(),
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return template


@router.get("/{template_id}", response_model=ProcedureTemplateResponse)
def get_template(
    template_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    template = db.query(ProcedureTemplate).filter(
        ProcedureTemplate.id == template_id,
        ProcedureTemplate.organization_id == current_user.organization_id,
    ).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    return template


@router.patch("/{template_id}", response_model=ProcedureTemplateResponse)
def update_template(
    template_id: int,
    template_in: ProcedureTemplateUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    template = db.query(ProcedureTemplate).filter(
        ProcedureTemplate.id == template_id,
        ProcedureTemplate.organization_id == current_user.organization_id,
    ).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    for field, value in template_in.model_dump(exclude_unset=True).items():
        setattr(template, field, value)
    db.commit()
    db.refresh(template)
    return template


@router.delete("/{template_id}", status_code=204)
def delete_template(
    template_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    template = db.query(ProcedureTemplate).filter(
        ProcedureTemplate.id == template_id,
        ProcedureTemplate.organization_id == current_user.organization_id,
    ).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    db.delete(template)
    db.commit()


@router.post("/{template_id}/items", response_model=ProcedureTemplateItemResponse, status_code=201)
def create_template_item(
    template_id: int,
    item_in: ProcedureTemplateItemCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    template = db.query(ProcedureTemplate).filter(
        ProcedureTemplate.id == template_id,
        ProcedureTemplate.organization_id == current_user.organization_id,
    ).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    item = ProcedureTemplateItem(
        organization_id=current_user.organization_id,
        template_id=template_id,
        **item_in.model_dump(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{template_id}/items/{item_id}", status_code=204)
def delete_template_item(
    template_id: int,
    item_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    item = db.query(ProcedureTemplateItem).filter(
        ProcedureTemplateItem.id == item_id,
        ProcedureTemplateItem.template_id == template_id,
        ProcedureTemplateItem.organization_id == current_user.organization_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    db.delete(item)
    db.commit()


@router.post("/{template_id}/apply", response_model=List[ProcedureTemplateItemResponse])
def apply_template(
    template_id: int,
    req: ApplyTemplateRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Clona todos os ProcedureTemplateItem como BudgetItem na BudgetOption indicada."""
    template = db.query(ProcedureTemplate).filter(
        ProcedureTemplate.id == template_id,
        ProcedureTemplate.organization_id == current_user.organization_id,
    ).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")

    option = db.query(BudgetOption).filter(
        BudgetOption.id == req.budget_option_id,
        BudgetOption.organization_id == current_user.organization_id,
    ).first()
    if not option:
        raise HTTPException(status_code=404, detail="Opção de orçamento não encontrada")

    existing_names = {item.name for item in option.items}
    for tpl_item in template.template_items:
        if tpl_item.name in existing_names:
            continue
        new_item = BudgetItem(
            organization_id=current_user.organization_id,
            option_id=option.id,
            name=tpl_item.name,
            category=tpl_item.category,
            amount=tpl_item.default_amount,
            show_in_proposal=tpl_item.show_in_proposal,
            sort_order=tpl_item.sort_order,
        )
        db.add(new_item)

    db.commit()
    db.refresh(option)

    total = sum((item.amount or Decimal("0")) for item in option.items if item.amount is not None)
    option.total_amount = total
    db.commit()

    return template.template_items
