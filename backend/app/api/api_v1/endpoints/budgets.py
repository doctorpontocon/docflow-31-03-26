import os
from typing import List, Any
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session
from sqlalchemy import func, distinct
from datetime import datetime, date

from ....api import deps
from ....models.models import User, Budget, Organization, PlanType, BudgetStatus, CrmStage, BudgetStageHistory, CrmTask, CrmNote, BudgetOption, Proposal, ProposalLayout, Pipeline, PipelineStage, DealStageHistory
from ....schemas import schemas
from ....schemas.schemas import GenerateProposalRequest, GenerateProposalResponse
from ....services import budget_service, pdf_service

router = APIRouter()

@router.get("/hospitals")
def list_hospitals(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """Retorna nomes de hospitais/clínicas já utilizados nos orçamentos desta organização."""
    rows = (
        db.query(distinct(BudgetOption.hospital_name))
        .join(Budget, Budget.id == BudgetOption.budget_id)
        .filter(
            Budget.organization_id == current_user.organization_id,
            BudgetOption.hospital_name.isnot(None),
            BudgetOption.hospital_name != "",
        )
        .all()
    )
    return [r[0] for r in rows if r[0]]


@router.get("/", response_model=List[schemas.BudgetResponse])
def read_budgets(
    db: Session = Depends(deps.get_db),
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(deps.get_current_user),
    status: str = None
) -> Any:
    query = db.query(Budget).filter(
        Budget.organization_id == current_user.organization_id,
        Budget.is_archived == False,
    )
    if status:
        query = query.filter(Budget.status == status)
    budgets = query.offset(skip).limit(limit).all()
    return budgets

@router.post("/", response_model=schemas.BudgetResponse)
def create_budget(
    *,
    db: Session = Depends(deps.get_db),
    budget_in: schemas.BudgetCreate,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    # 1. Check Plan Limits — query org explicitly to avoid lazy-load issues
    org = db.query(Organization).filter(Organization.id == current_user.organization_id).first()
    if org and org.plan == PlanType.FREE:
        start_date = datetime(date.today().year, date.today().month, 1)
        count = db.query(Budget).filter(
            Budget.organization_id == current_user.organization_id,
            Budget.created_at >= start_date
        ).count()
        if count >= 20:
            raise HTTPException(status_code=403, detail="Limite do plano Free atingido (20 orçamentos/mês). Faça upgrade para o Pro.")

    # 2. Prepare Data
    budget_data = budget_in.model_dump()
    budget = Budget(**budget_data, organization_id=current_user.organization_id)
    
    # 3. Calculations
    budget_service.update_budget_totals(budget)
    budget.probability_score = budget_service.calculate_probability(budget)

    db.add(budget)
    db.commit()
    db.refresh(budget)

    # Garante que etapas existam (seed automático – caso o usuário nunca tenha acessado o CRM)
    stage_count = db.query(CrmStage).filter(CrmStage.organization_id == current_user.organization_id).count()
    if stage_count == 0:
        defaults = [
            CrmStage(organization_id=current_user.organization_id, name="Novo Lead",        order=0, sla_hours=24),
            CrmStage(organization_id=current_user.organization_id, name="Proposta Enviada", order=1, sla_hours=48),
            CrmStage(organization_id=current_user.organization_id, name="Negociando",       order=2, sla_hours=72),
            CrmStage(organization_id=current_user.organization_id, name="Aguardando",       order=3, sla_hours=96),
            CrmStage(organization_id=current_user.organization_id, name="Fechado",          order=4, sla_hours=999, is_won=True),
            CrmStage(organization_id=current_user.organization_id, name="Perdido",          order=5, sla_hours=999, is_lost=True),
        ]
        db.add_all(defaults)
        db.commit()

    # Auto-assign: colocar na primeira etapa CRM da organização
    first_stage = (
        db.query(CrmStage)
        .filter(CrmStage.organization_id == current_user.organization_id)
        .order_by(CrmStage.order.asc())
        .first()
    )
    if first_stage:
        budget.stage_id = first_stage.id
        budget.stage_entered_at = datetime.utcnow()
        history = BudgetStageHistory(
            budget_id=budget.id,
            stage_id=first_stage.id,
            entered_at=budget.stage_entered_at,
        )
        db.add(history)
        db.commit()
        db.refresh(budget)

    # Auto-assign V2: pipeline padrão → primeira stage "Orçamento Enviado" (ou first)
    default_pipeline = (
        db.query(Pipeline)
        .filter(Pipeline.organization_id == current_user.organization_id, Pipeline.is_default == True)
        .first()
    )
    if not default_pipeline:
        default_pipeline = (
            db.query(Pipeline)
            .filter(Pipeline.organization_id == current_user.organization_id)
            .order_by(Pipeline.created_at.asc())
            .first()
        )
    if default_pipeline:
        # Tentar "Orçamento Enviado", senão primeira stage ativa
        target_stage = (
            db.query(PipelineStage)
            .filter(
                PipelineStage.pipeline_id == default_pipeline.id,
                PipelineStage.is_won == False,
                PipelineStage.is_lost == False,
            )
            .order_by(PipelineStage.order.asc())
            .first()
        )
        if target_stage:
            budget.pipeline_id = default_pipeline.id
            budget.pipeline_stage_id = target_stage.id
            deal_hist = DealStageHistory(
                budget_id=budget.id,
                pipeline_id=default_pipeline.id,
                stage_id=target_stage.id,
                entered_at=datetime.utcnow(),
            )
            db.add(deal_hist)
            db.commit()
            db.refresh(budget)

    return budget


@router.get("/{id}/detail")
def get_budget_detail(
    *,
    id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(
        Budget.id == id, Budget.organization_id == current_user.organization_id
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    tasks = db.query(CrmTask).filter(CrmTask.budget_id == id).order_by(CrmTask.created_at).all()
    notes = db.query(CrmNote).filter(CrmNote.budget_id == id).order_by(CrmNote.created_at.desc()).all()
    return {
        **{c.name: getattr(budget, c.name) for c in budget.__table__.columns},
        "tasks": [{"id": t.id, "title": t.title, "done": t.done, "due_date": t.due_date, "created_at": str(t.created_at), "budget_id": t.budget_id} for t in tasks],
        "notes": [{"id": n.id, "text": n.text, "note_type": n.note_type, "created_at": str(n.created_at), "budget_id": n.budget_id} for n in notes],
    }


@router.put("/{id}", response_model=schemas.BudgetResponse)
def update_budget(
    *,
    db: Session = Depends(deps.get_db),
    id: int,
    budget_in: schemas.BudgetUpdate,
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    
    update_data = budget_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(budget, field, value)
    
    # Recalculate logic
    budget_service.update_budget_totals(budget)
    budget.probability_score = budget_service.calculate_probability(budget)
    
    # Handle Status Changes
    if budget.status in [BudgetStatus.WON, BudgetStatus.LOST] and not budget.closed_at:
        budget.closed_at = datetime.utcnow()
    
    if budget.status == BudgetStatus.LOST and not budget.lost_reason:
         raise HTTPException(status_code=400, detail="Lost reason required when status is LOST")

    db.add(budget)
    db.commit()
    db.refresh(budget)
    return budget

@router.post("/{id}/pdf")
def generate_pdf(
    *,
    id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
):
    budget = db.query(Budget).filter(Budget.id == id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
        
    pdf_buffer = pdf_service.generate_budget_pdf(budget)
    
    return Response(
        content=pdf_buffer.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=orcamento_{budget.id}.pdf"}
    )

@router.delete("/{id}")
def delete_budget(
    *,
    id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    from ....models.models import (
        UserRole, BudgetStageHistory, DealStageHistory, DealChecklistStatus,
        SurgeryEvent, CrmTask, CrmNote, BudgetOption, BudgetItem, Interaction, Proposal,
    )
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Apenas administradores podem excluir orçamentos")
    budget = db.query(Budget).filter(Budget.id == id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")

    # Deletar registros dependentes em ordem correta (respeitar FK)
    db.query(BudgetStageHistory).filter(BudgetStageHistory.budget_id == id).delete()
    db.query(DealStageHistory).filter(DealStageHistory.budget_id == id).delete()
    db.query(DealChecklistStatus).filter(DealChecklistStatus.budget_id == id).delete()
    db.query(SurgeryEvent).filter(SurgeryEvent.budget_id == id).delete()
    db.query(CrmTask).filter(CrmTask.budget_id == id).delete()
    db.query(CrmNote).filter(CrmNote.budget_id == id).delete()
    # BudgetItem referencia BudgetOption — deve ser deletado ANTES
    option_ids = db.query(BudgetOption.id).filter(BudgetOption.budget_id == id).subquery()
    db.query(BudgetItem).filter(BudgetItem.option_id.in_(option_ids)).delete(synchronize_session="fetch")
    db.query(BudgetOption).filter(BudgetOption.budget_id == id).delete()
    db.query(Interaction).filter(Interaction.budget_id == id).delete()
    db.query(Proposal).filter(Proposal.budget_id == id).delete()

    db.delete(budget)
    db.commit()
    return {"ok": True}


@router.get("/archived", response_model=List[schemas.BudgetResponse])
def list_archived_budgets(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    return (
        db.query(Budget)
        .filter(Budget.organization_id == current_user.organization_id, Budget.is_archived == True)
        .order_by(Budget.created_at.desc())
        .all()
    )


@router.patch("/{id}/archive", response_model=schemas.BudgetResponse)
def archive_budget(
    *,
    id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    budget.is_archived = True
    # Archive associated surgery events
    from ....models.models import SurgeryEvent
    db.query(SurgeryEvent).filter(
        SurgeryEvent.budget_id == id,
        SurgeryEvent.organization_id == current_user.organization_id,
    ).update({"is_archived": True})
    db.commit()
    db.refresh(budget)
    return budget


@router.patch("/{id}/unarchive", response_model=schemas.BudgetResponse)
def unarchive_budget(
    *,
    id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(Budget.id == id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    budget.is_archived = False
    # Unarchive associated surgery events so they reappear in the calendar
    from ....models.models import SurgeryEvent
    db.query(SurgeryEvent).filter(
        SurgeryEvent.budget_id == id,
        SurgeryEvent.organization_id == current_user.organization_id,
    ).update({"is_archived": False})
    db.commit()
    db.refresh(budget)
    return budget

@router.get("/{id}/stage_history")
def get_stage_history(
    *,
    id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    from ....models.models import BudgetStageHistory
    budget = db.query(Budget).filter(Budget.id == id, Budget.organization_id == current_user.organization_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    history = db.query(BudgetStageHistory).filter(BudgetStageHistory.budget_id == id).order_by(BudgetStageHistory.entered_at).all()
    return history


@router.post("/{id}/generate-proposal", response_model=GenerateProposalResponse)
def generate_proposal(
    *,
    id: int,
    req: GenerateProposalRequest,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
):
    """
    Gera PDF de proposta para o orçamento:
    1. Usa BudgetOption selecionada (se existir) ou campos flat
    2. Mescla com ProposalLayout (cover page) se solicitado
    3. Salva PDF em uploads/proposals/{org_id}/
    4. Cria registro em Proposal
    5. Move budget para a etapa "Proposta Enviada"
    """
    budget = db.query(Budget).filter(
        Budget.id == id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    if not budget.patient_name:
        raise HTTPException(status_code=400, detail="Orçamento sem nome do paciente")

    # Encontrar opção selecionada (fallback: primeira opção, se existir)
    selected_option = None
    for opt in budget.options:
        if opt.is_selected:
            selected_option = opt
            break
    if selected_option is None and getattr(budget, "options", None):
        try:
            selected_option = sorted(list(budget.options), key=lambda o: o.id or 0)[0]
        except Exception:
            selected_option = None

    # Resolver layout (para conseguir gerar o PDF já na orientação correta)
    layout_id = req.layout_id
    if layout_id is None and budget.doctor_id:
        layout_obj = (
            db.query(ProposalLayout)
            .filter(
                ProposalLayout.organization_id == current_user.organization_id,
                ProposalLayout.doctor_id == budget.doctor_id,
            )
            .order_by(ProposalLayout.created_at.desc())
            .first()
        )
        if layout_obj:
            layout_id = layout_obj.id

    layout = None
    layout_path = None
    if layout_id:
        layout = db.query(ProposalLayout).filter(
            ProposalLayout.id == layout_id,
            ProposalLayout.organization_id == current_user.organization_id,
        ).first()
        if layout and os.path.exists(layout.file_path):
            layout_path = layout.file_path

    # Gerar PDF
    if req.pdf_format == 'social':
        pdf_bytes = pdf_service.build_social_pdf(
            budget,
            selected_option=selected_option,
        )
    else:
        pdf_bytes = pdf_service.build_proposal_pdf(
            budget,
            selected_option=selected_option,
            layout_pdf_path=layout_path,
        )

    # Mesclar com layout se solicitado
    if layout_path:
        pdf_bytes = pdf_service.merge_with_layout(layout_path, pdf_bytes)

    # Salvar PDF
    version = db.query(Proposal).filter(Proposal.budget_id == id).count() + 1
    org_dir = os.path.join("uploads", "proposals", str(current_user.organization_id))
    os.makedirs(org_dir, exist_ok=True)
    filename = f"{id}_v{version}.pdf"
    pdf_path = os.path.join(org_dir, filename)
    with open(pdf_path, "wb") as f:
        f.write(pdf_bytes)

    # Criar registro Proposal
    proposal = Proposal(
        organization_id=current_user.organization_id,
        budget_id=id,
        pdf_path=pdf_path,
        version=version,
        layout_id=layout_id,
    )
    db.add(proposal)
    db.flush()

    # Mover para "Proposta Enviada"
    stage_name = "Proposta Enviada"
    stage = db.query(CrmStage).filter(
        CrmStage.organization_id == current_user.organization_id,
        CrmStage.name == stage_name,
    ).first()
    if not stage:
        max_order = db.query(CrmStage).filter(
            CrmStage.organization_id == current_user.organization_id
        ).count()
        stage = CrmStage(
            organization_id=current_user.organization_id,
            name=stage_name,
            order=max_order + 1,
            sla_hours=72,
        )
        db.add(stage)
        db.flush()

    budget.stage_id = stage.id
    budget.stage_entered_at = datetime.utcnow()
    history = BudgetStageHistory(
        budget_id=budget.id,
        stage_id=stage.id,
        entered_at=budget.stage_entered_at,
    )
    db.add(history)
    db.commit()
    db.refresh(proposal)

    pdf_url = f"/uploads/proposals/{current_user.organization_id}/{filename}"
    return GenerateProposalResponse(
        proposal_id=proposal.id,
        pdf_url=pdf_url,
        stage_moved_to=stage.name,
    )


@router.patch("/{id}/surgery-value", response_model=schemas.BudgetResponse)
def set_surgery_value(
    *,
    id: int,
    value: float,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """Define o valor do orçamento enviado ao paciente (deal value)."""
    if value < 0:
        raise HTTPException(status_code=400, detail="Valor não pode ser negativo")
    budget = db.query(Budget).filter(
        Budget.id == id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    budget.surgery_value = value
    db.commit()
    db.refresh(budget)
    return budget


@router.patch("/{id}/sla", response_model=schemas.BudgetResponse)
def set_card_sla(
    *,
    id: int,
    minutes: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    """Define o SLA individual (em minutos) para uma proposta especifica."""
    budget = db.query(Budget).filter(
        Budget.id == id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    budget.card_sla_hours = minutes  # coluna armazena minutos (nome legado)
    db.commit()
    db.refresh(budget)
    return budget


@router.get("/{id}/proposals", response_model=List[schemas.ProposalResponse])
def list_proposals(
    *,
    id: int,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_user),
) -> Any:
    budget = db.query(Budget).filter(
        Budget.id == id,
        Budget.organization_id == current_user.organization_id,
    ).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    return budget.proposals
