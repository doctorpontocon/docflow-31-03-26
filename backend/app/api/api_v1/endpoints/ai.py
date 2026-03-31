from typing import Any
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ....api import deps
from ....models.models import User, Budget
from ....schemas import schemas
from ....services.spin_service import SemanticSPINProvider, SPINRequest

router = APIRouter()


def get_spin_provider():
    return SemanticSPINProvider()


@router.post("/spin_reply", response_model=schemas.SPINReplyResponse)
def spin_reply(
    payload: schemas.SPINReplyRequest,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget_context = None
    if payload.budget_id:
        budget = db.query(Budget).filter(
            Budget.id == payload.budget_id,
            Budget.organization_id == current_user.organization_id,
        ).first()
        if budget:
            budget_context = {
                "patient_name": budget.patient_name,
                "procedure_name": budget.procedure_name,
                "total_amount": budget.total_amount,
                "status": budget.status.value if budget.status else None,
                "probability_score": budget.probability_score,
            }

    provider = get_spin_provider()
    request = SPINRequest(
        patient_message=payload.patient_message,
        objection_type=payload.objection_type,
        context=payload.context,
        conversation_id=payload.conversation_id,
        budget_context=budget_context,
    )
    reply = provider.generate_reply(request)
    return {
        "spin_diagnosis": reply.spin_diagnosis,
        "objection_detected": reply.objection_detected,
        "whatsapp_messages": reply.whatsapp_messages,
        "spin_questions": reply.spin_questions,
        "suggested_next_action": reply.suggested_next_action,
    }
