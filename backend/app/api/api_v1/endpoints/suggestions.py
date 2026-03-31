from typing import Any, List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime

from ....api import deps
from ....models.models import User, Suggestion
from pydantic import BaseModel

router = APIRouter()


class SuggestionCreate(BaseModel):
    text: str


class SuggestionOut(BaseModel):
    id: int
    text: str
    created_at: datetime
    user_name: str

    class Config:
        from_attributes = True


@router.post("/", response_model=SuggestionOut)
def create_suggestion(
    payload: SuggestionCreate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    if not payload.text or not payload.text.strip():
        raise HTTPException(status_code=422, detail="Texto da sugestão não pode ser vazio.")
    suggestion = Suggestion(
        user_id=current_user.id,
        organization_id=current_user.organization_id,
        text=payload.text.strip(),
        created_at=datetime.utcnow(),
    )
    db.add(suggestion)
    db.commit()
    db.refresh(suggestion)
    return SuggestionOut(
        id=suggestion.id,
        text=suggestion.text,
        created_at=suggestion.created_at,
        user_name=current_user.name or current_user.email,
    )


@router.get("/", response_model=List[SuggestionOut])
def list_suggestions(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    rows = (
        db.query(Suggestion, User)
        .join(User, Suggestion.user_id == User.id)
        .filter(Suggestion.organization_id == current_user.organization_id)
        .order_by(Suggestion.created_at.desc())
        .all()
    )
    return [
        SuggestionOut(
            id=s.id,
            text=s.text,
            created_at=s.created_at,
            user_name=u.name or u.email,
        )
        for s, u in rows
    ]
