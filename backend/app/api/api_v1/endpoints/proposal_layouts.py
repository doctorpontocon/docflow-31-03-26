"""
Endpoint: /proposal-layouts
Upload de PDFs de capa/layout por médico.
"""
import os
import shutil
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user
from app.models.models import ProposalLayout
from app.schemas.schemas import ProposalLayoutResponse

router = APIRouter()

UPLOAD_DIR = "uploads/proposal_layouts"


def _get_upload_dir(org_id: int) -> str:
    path = os.path.join(UPLOAD_DIR, str(org_id))
    os.makedirs(path, exist_ok=True)
    return path


@router.get("/", response_model=List[ProposalLayoutResponse])
def list_layouts(
    doctor_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = db.query(ProposalLayout).filter(
        ProposalLayout.organization_id == current_user.organization_id
    )
    if doctor_id is not None:
        q = q.filter(ProposalLayout.doctor_id == doctor_id)
    return q.order_by(ProposalLayout.created_at.desc()).all()


@router.post("/", response_model=ProposalLayoutResponse, status_code=201)
async def upload_layout(
    name: str = Form(...),
    doctor_id: Optional[int] = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Somente arquivos PDF são aceitos")

    upload_dir = _get_upload_dir(current_user.organization_id)
    safe_name = file.filename.replace(" ", "_")
    file_path = os.path.join(upload_dir, safe_name)

    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    layout = ProposalLayout(
        organization_id=current_user.organization_id,
        doctor_id=doctor_id,
        name=name,
        file_path=file_path,
    )
    db.add(layout)
    db.commit()
    db.refresh(layout)
    return layout


@router.get("/{layout_id}", response_model=ProposalLayoutResponse)
def get_layout(
    layout_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    layout = db.query(ProposalLayout).filter(
        ProposalLayout.id == layout_id,
        ProposalLayout.organization_id == current_user.organization_id,
    ).first()
    if not layout:
        raise HTTPException(status_code=404, detail="Layout não encontrado")
    return layout


@router.delete("/{layout_id}", status_code=204)
def delete_layout(
    layout_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    layout = db.query(ProposalLayout).filter(
        ProposalLayout.id == layout_id,
        ProposalLayout.organization_id == current_user.organization_id,
    ).first()
    if not layout:
        raise HTTPException(status_code=404, detail="Layout não encontrado")
    try:
        if layout.file_path and os.path.exists(layout.file_path):
            os.remove(layout.file_path)
    except OSError:
        pass
    db.delete(layout)
    db.commit()
