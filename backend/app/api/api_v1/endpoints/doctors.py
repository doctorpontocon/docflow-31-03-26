"""
Endpoint: /doctors
CRUD de médicos por organização.
"""
import os
import shutil
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user
from app.models.models import Doctor
from app.schemas.schemas import DoctorCreate, DoctorUpdate, DoctorResponse

router = APIRouter()

DOCTOR_IMAGES_DIR = "uploads/doctor_images"


def _doctor_upload_dir(org_id: int, doctor_id: int) -> str:
    path = os.path.join(DOCTOR_IMAGES_DIR, str(org_id), str(doctor_id))
    os.makedirs(path, exist_ok=True)
    return path


@router.get("/", response_model=List[DoctorResponse])
def list_doctors(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return (
        db.query(Doctor)
        .filter(
            Doctor.organization_id == current_user.organization_id,
            Doctor.is_active == True,
        )
        .order_by(Doctor.name)
        .all()
    )


@router.post("/", response_model=DoctorResponse, status_code=201)
def create_doctor(
    doctor_in: DoctorCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    doctor = Doctor(
        organization_id=current_user.organization_id,
        **doctor_in.model_dump(),
    )
    db.add(doctor)
    db.commit()
    db.refresh(doctor)
    return doctor


@router.get("/{doctor_id}", response_model=DoctorResponse)
def get_doctor(
    doctor_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    doctor = db.query(Doctor).filter(
        Doctor.id == doctor_id,
        Doctor.organization_id == current_user.organization_id,
    ).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Médico não encontrado")
    return doctor


@router.patch("/{doctor_id}", response_model=DoctorResponse)
def update_doctor(
    doctor_id: int,
    doctor_in: DoctorUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    doctor = db.query(Doctor).filter(
        Doctor.id == doctor_id,
        Doctor.organization_id == current_user.organization_id,
    ).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Médico não encontrado")

    for field, value in doctor_in.model_dump(exclude_unset=True).items():
        setattr(doctor, field, value)

    db.commit()
    db.refresh(doctor)
    return doctor


@router.delete("/{doctor_id}", status_code=204)
def delete_doctor(
    doctor_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Soft-delete: marca médico como inativo."""
    doctor = db.query(Doctor).filter(
        Doctor.id == doctor_id,
        Doctor.organization_id == current_user.organization_id,
    ).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Médico não encontrado")
    doctor.is_active = False
    db.commit()


@router.post("/{doctor_id}/images", response_model=DoctorResponse)
async def upload_doctor_images(
    doctor_id: int,
    header_image: Optional[UploadFile] = File(None),
    logo_image: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Faz upload da imagem de cabeçalho e/ou logo do médico para o PDF."""
    doctor = db.query(Doctor).filter(
        Doctor.id == doctor_id,
        Doctor.organization_id == current_user.organization_id,
    ).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Médico não encontrado")

    upload_dir = _doctor_upload_dir(current_user.organization_id, doctor_id)

    if header_image and header_image.filename:
        ext = os.path.splitext(header_image.filename)[1].lower()
        dest = os.path.join(upload_dir, f"header{ext}")
        with open(dest, "wb") as f:
            shutil.copyfileobj(header_image.file, f)
        doctor.header_image_path = dest

    if logo_image and logo_image.filename:
        ext = os.path.splitext(logo_image.filename)[1].lower()
        dest = os.path.join(upload_dir, f"logo{ext}")
        with open(dest, "wb") as f:
            shutil.copyfileobj(logo_image.file, f)
        doctor.logo_image_path = dest

    db.commit()
    db.refresh(doctor)
    return doctor
