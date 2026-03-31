from typing import List, Any
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ....api import deps
from ....models.models import User, Interaction, Budget
from ....schemas import schemas

router = APIRouter()

@router.get("/", response_model=List[schemas.InteractionResponse])
def read_interactions(
    db: Session = Depends(deps.get_db),
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(deps.get_current_user),
    budget_id: int = None
) -> Any:
    query = db.query(Interaction).filter(Interaction.organization_id == current_user.organization_id)
    if budget_id:
        query = query.filter(Interaction.budget_id == budget_id)
    return query.offset(skip).limit(limit).all()

@router.post("/", response_model=schemas.InteractionResponse)
def create_interaction(
    *,
    db: Session = Depends(deps.get_db),
    interaction_in: schemas.InteractionCreate,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == interaction_in.budget_id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
        
    interaction = Interaction(
        **interaction_in.dict(),
        organization_id=current_user.organization_id
    )
    db.add(interaction)
    db.commit()
    db.refresh(interaction)
    return interaction
