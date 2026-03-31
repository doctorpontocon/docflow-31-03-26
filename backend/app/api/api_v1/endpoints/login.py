from datetime import timedelta
from typing import Any
from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from ....core import security
from ....core.config import settings
from ....db.session import SessionLocal
from ....api import deps
from ....models.models import User, Organization
from ....schemas import schemas

router = APIRouter()

@router.post("/access-token", response_model=schemas.Token)
def login_access_token(
    db: Session = Depends(deps.get_db), form_data: OAuth2PasswordRequestForm = Depends()
) -> Any:
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not security.verify_password(form_data.password, user.password_hash):
        raise HTTPException(status_code=400, detail="Incorrect email or password")
    
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return {
        "access_token": security.create_access_token(
            {"sub": user.email}, expires_delta=access_token_expires
        ),
        "token_type": "bearer",
    }


@router.get("/me", response_model=schemas.UserResponse)
def get_me(
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    return current_user
# Note: create_access_token first arg changed to dict in implementation details but passing email string as subject is common
# Let's fix create_access_token usage. Currently security.py expects a dict.

@router.post("/register", response_model=schemas.UserResponse)
def register_user(
    *,
    db: Session = Depends(deps.get_db),
    user_in: schemas.UserCreate,
) -> Any:
    user = db.query(User).filter(User.email == user_in.email).first()
    if user:
        raise HTTPException(
            status_code=400,
            detail="The user with this username already exists in the system",
        )
    
    # Create Organization first
    org = Organization(name=user_in.organization_name, plan=user_in.plan)
    db.add(org)
    db.commit()
    db.refresh(org)

    user = User(
        email=user_in.email,
        password_hash=security.get_password_hash(user_in.password),
        name=user_in.name,
        organization_id=org.id,
        role=user_in.role
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
