from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, Float, DateTime, Enum, JSON, Text, Numeric
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
from ..db.session import Base
import uuid

class PlanType(str, enum.Enum):
    FREE = "free"
    PRO = "pro"
    ENTERPRISE = "enterprise"

class UserRole(str, enum.Enum):
    ADMIN = "admin"
    DOCTOR = "doctor"
    SECRETARY = "secretary"

class BudgetStatus(str, enum.Enum):
    NEW = "new"
    SENT = "sent"
    NEGOTIATING = "negotiating"
    WAITING = "waiting"
    WON = "won"
    LOST = "lost"

class ItemCategory(str, enum.Enum):
    HOSPITAL_MATERIAL = "hospital_material"
    ANESTHETIST = "anesthetist"
    SURGICAL_TEAM = "surgical_team"
    OTHER = "other"
    CUSTOM = "custom"

class Organization(Base):
    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)
    plan = Column(Enum(PlanType), default=PlanType.FREE)
    created_at = Column(DateTime, default=datetime.utcnow)

    users = relationship("User", back_populates="organization")
    budgets = relationship("Budget", back_populates="organization")
    interactions = relationship("Interaction", back_populates="organization")
    crm_stages = relationship("CrmStage", back_populates="organization")
    surgery_events = relationship("SurgeryEvent", back_populates="organization")

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"))
    name = Column(String)
    email = Column(String, unique=True, index=True)
    password_hash = Column(String)
    role = Column(Enum(UserRole), default=UserRole.DOCTOR)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="users")

class Budget(Base):
    __tablename__ = "budgets"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"))
    
    # Patient Info
    patient_name = Column(String, index=True)
    patient_phone = Column(String)
    patient_email = Column(String, nullable=True)

    # Origem do paciente (CRM / marketing)
    lead_source = Column(String, nullable=True)  # Instagram, Indicação, Facebook, etc.
    referral_name = Column(String, nullable=True)  # quem indicou (quando lead_source = Indicação)
    upsell_from_consultation = Column(Boolean, default=False)
    
    # Procedure Info
    procedure_name = Column(String)
    doctor_name = Column(String)
    hospital_material = Column(Float, default=0.0)
    anesthetist = Column(Float, default=0.0)
    surgical_team = Column(Float, default=0.0)
    other_costs = Column(Float, default=0.0)
    
    # Calculated
    total_amount = Column(Float, default=0.0)
    
    # CRM Status
    status = Column(Enum(BudgetStatus), default=BudgetStatus.NEW)
    lost_reason = Column(String, nullable=True) # "Price", "Competitor", "No Answer"
    lost_reason_details = Column(Text, nullable=True)
    probability_score = Column(Integer, default=50) # 0-100

    # CRM Stage (V1.1)
    stage_id = Column(Integer, ForeignKey("crm_stages.id"), nullable=True)
    stage_entered_at = Column(DateTime, nullable=True)
    card_sla_hours = Column(Integer, nullable=True)  # SLA individual por proposta

    # CRM V2: funil/pipeline e estágio do funil
    pipeline_id = Column(Integer, ForeignKey("pipelines.id"), nullable=True)
    pipeline_stage_id = Column(Integer, ForeignKey("pipeline_stages.id"), nullable=True)

    # Checklist da cirurgia (V2)
    checklist_id = Column(Integer, ForeignKey("surgery_checklists.id"), nullable=True)

    # Arquivamento de card
    is_archived = Column(Boolean, default=False, nullable=False)

    # Valor do orçamento enviado ao paciente (deal value)
    surgery_value = Column(Float, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    closed_at = Column(DateTime, nullable=True)

    # V3: campos novos
    doctor_id = Column(Integer, ForeignKey("doctors.id"), nullable=True)
    payment_terms = Column(Text, nullable=True)
    validity_days = Column(Integer, default=10)
    hospital_name = Column(String(300), nullable=True)
    observations = Column(Text, nullable=True)

    organization = relationship("Organization", back_populates="budgets")
    interactions = relationship("Interaction", back_populates="budget")
    stage = relationship("CrmStage", back_populates="budgets", foreign_keys=[stage_id])
    stage_history = relationship("BudgetStageHistory", back_populates="budget")
    pipeline = relationship("Pipeline", back_populates="budgets", foreign_keys=[pipeline_id])
    pipeline_stage = relationship("PipelineStage", back_populates="budgets", foreign_keys=[pipeline_stage_id])
    deal_stage_history = relationship("DealStageHistory", back_populates="budget")
    checklist = relationship("SurgeryChecklist", back_populates="budgets", foreign_keys=[checklist_id])
    tasks = relationship("CrmTask", back_populates="budget", cascade="all, delete-orphan")
    notes = relationship("CrmNote", back_populates="budget", cascade="all, delete-orphan")
    doctor = relationship("Doctor", back_populates="budgets", foreign_keys="[Budget.doctor_id]")
    options = relationship("BudgetOption", back_populates="budget", cascade="all, delete-orphan")
    proposals = relationship("Proposal", back_populates="budget", cascade="all, delete-orphan")

class Interaction(Base):
    __tablename__ = "interactions"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"))
    budget_id = Column(Integer, ForeignKey("budgets.id"))
    
    channel = Column(String) # WhatsApp, Email, Phone, Meeting
    note = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="interactions")
    budget = relationship("Budget", back_populates="interactions")


class CrmStage(Base):
    __tablename__ = "crm_stages"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    name = Column(String, nullable=False)
    order = Column(Integer, default=0)
    color = Column(String, default="#6B7280")
    sla_hours = Column(Integer, nullable=True)  # None = sem SLA
    is_won = Column(Boolean, default=False)
    is_lost = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="crm_stages")
    budgets = relationship("Budget", back_populates="stage")
    history = relationship("BudgetStageHistory", back_populates="stage")


class BudgetStageHistory(Base):
    __tablename__ = "budget_stage_history"

    id = Column(Integer, primary_key=True, index=True)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=False)
    stage_id = Column(Integer, ForeignKey("crm_stages.id"), nullable=False)
    entered_at = Column(DateTime, default=datetime.utcnow)
    left_at = Column(DateTime, nullable=True)
    duration_hours = Column(Float, nullable=True)

    budget = relationship("Budget", back_populates="stage_history")
    stage = relationship("CrmStage", back_populates="history")


class SurgeryEvent(Base):
    __tablename__ = "surgery_events"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=True)
    title = Column(String, nullable=False)
    patient_name = Column(String, nullable=True)
    procedure_name = Column(String, nullable=True)
    doctor_name = Column(String, nullable=True)
    hospital = Column(String, nullable=True)
    scheduled_at = Column(DateTime, nullable=False)
    duration_minutes = Column(Integer, default=60)
    notes = Column(Text, nullable=True)
    status = Column(String, default="scheduled")  # scheduled, done, cancelled
    event_type = Column(String, default="surgery")  # surgery, followup
    is_archived = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="surgery_events")
    budget = relationship("Budget")


class CrmTask(Base):
    __tablename__ = "crm_tasks"

    id = Column(Integer, primary_key=True, index=True)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=False)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    title = Column(String, nullable=False)
    done = Column(Boolean, default=False)
    due_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    budget = relationship("Budget", back_populates="tasks")


class CrmNote(Base):
    __tablename__ = "crm_notes"

    id = Column(Integer, primary_key=True, index=True)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=False)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    text = Column(Text, nullable=False)
    note_type = Column(String, default="note")  # note, call, email, whatsapp, meeting
    created_at = Column(DateTime, default=datetime.utcnow)

    budget = relationship("Budget", back_populates="notes")


# ─── CRM V2: Pipelines (Funis) ───────────────────────────────────────────────

class Pipeline(Base):
    __tablename__ = "pipelines"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    name = Column(String(200), nullable=False)
    is_default = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization")
    stages = relationship("PipelineStage", back_populates="pipeline", cascade="all, delete-orphan")
    budgets = relationship("Budget", back_populates="pipeline")


class PipelineStage(Base):
    __tablename__ = "pipeline_stages"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    pipeline_id = Column(Integer, ForeignKey("pipelines.id"), nullable=False)
    name = Column(String(200), nullable=False)
    order = Column(Integer, default=0)
    color = Column(String, default="#6B7280")
    sla_hours = Column(Integer, nullable=True)
    is_won = Column(Boolean, default=False)
    is_lost = Column(Boolean, default=False)
    requires_checklist_complete = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    pipeline = relationship("Pipeline", back_populates="stages")
    budgets = relationship("Budget", back_populates="pipeline_stage")
    history = relationship("DealStageHistory", back_populates="stage")


class DealStageHistory(Base):
    __tablename__ = "deal_stage_history"

    id = Column(Integer, primary_key=True, index=True)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=False)
    pipeline_id = Column(Integer, ForeignKey("pipelines.id"), nullable=False)
    stage_id = Column(Integer, ForeignKey("pipeline_stages.id"), nullable=False)
    entered_at = Column(DateTime, default=datetime.utcnow)
    left_at = Column(DateTime, nullable=True)
    duration_hours = Column(Float, nullable=True)

    budget = relationship("Budget", back_populates="deal_stage_history")
    stage = relationship("PipelineStage", back_populates="history")


# ─── Checklist de Cirurgia ───────────────────────────────────────────────────

class SurgeryChecklist(Base):
    __tablename__ = "surgery_checklists"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    name = Column(String(200), nullable=False)
    procedure_name = Column(String(200), nullable=True)
    is_default = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization")
    items = relationship("ChecklistItem", back_populates="checklist", cascade="all, delete-orphan")
    budgets = relationship("Budget", back_populates="checklist")


class ChecklistItem(Base):
    __tablename__ = "checklist_items"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    checklist_id = Column(Integer, ForeignKey("surgery_checklists.id"), nullable=False)
    title = Column(String(200), nullable=False)
    is_required = Column(Boolean, default=True)
    sort_order = Column(Integer, default=0)

    organization = relationship("Organization")
    checklist = relationship("SurgeryChecklist", back_populates="items")
    statuses = relationship("DealChecklistStatus", back_populates="item", cascade="all, delete-orphan")


class DealChecklistStatus(Base):
    __tablename__ = "deal_checklist_status"

    id = Column(Integer, primary_key=True, index=True)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=False)
    checklist_item_id = Column(Integer, ForeignKey("checklist_items.id"), nullable=False)
    done = Column(Boolean, default=False)
    done_at = Column(DateTime, nullable=True)
    done_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    item = relationship("ChecklistItem", back_populates="statuses")


# ─── V3: Aba de Orçamento ────────────────────────────────────────────────────

class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    name = Column(String(200), nullable=False)
    crm_number = Column(String(50), nullable=True)
    rqe_number = Column(String(50), nullable=True)
    specialty = Column(String(100), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    header_image_path = Column(String(500), nullable=True)
    logo_image_path = Column(String(500), nullable=True)

    organization = relationship("Organization", backref="doctors")
    budgets = relationship("Budget", back_populates="doctor", foreign_keys="[Budget.doctor_id]")
    layouts = relationship("ProposalLayout", back_populates="doctor")


class BudgetOption(Base):
    """Uma opção de hospital/plano para um orçamento. Um orçamento pode ter N opções."""
    __tablename__ = "budget_options"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=False)
    hospital_name = Column(String(200), nullable=False)
    is_selected = Column(Boolean, default=False)
    notes = Column(Text, nullable=True)
    total_amount = Column(Numeric(14, 2), default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization")
    budget = relationship("Budget", back_populates="options")
    items = relationship("BudgetItem", back_populates="option", cascade="all, delete-orphan", order_by="BudgetItem.sort_order")


class BudgetItem(Base):
    """Item de custo dentro de uma BudgetOption."""
    __tablename__ = "budget_items"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    option_id = Column(Integer, ForeignKey("budget_options.id"), nullable=False)
    name = Column(String(200), nullable=False)
    category = Column(Enum(ItemCategory), default=ItemCategory.CUSTOM)
    amount = Column(Numeric(14, 2), nullable=True)
    show_in_proposal = Column(Boolean, default=True)
    sort_order = Column(Integer, default=0)

    organization = relationship("Organization")
    option = relationship("BudgetOption", back_populates="items")


class ProcedureTemplate(Base):
    """Template reutilizável de itens de custo para um tipo de procedimento."""
    __tablename__ = "procedure_templates"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    name = Column(String(200), nullable=False)
    procedure_name = Column(String(200), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization")
    template_items = relationship(
        "ProcedureTemplateItem", back_populates="template",
        cascade="all, delete-orphan", order_by="ProcedureTemplateItem.sort_order"
    )


class ProcedureTemplateItem(Base):
    __tablename__ = "procedure_template_items"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    template_id = Column(Integer, ForeignKey("procedure_templates.id"), nullable=False)
    name = Column(String(200), nullable=False)
    category = Column(Enum(ItemCategory), default=ItemCategory.CUSTOM)
    default_amount = Column(Numeric(14, 2), nullable=True)
    show_in_proposal = Column(Boolean, default=True)
    sort_order = Column(Integer, default=0)

    organization = relationship("Organization")
    template = relationship("ProcedureTemplate", back_populates="template_items")


class ProposalLayout(Base):
    """PDF de capa/layout enviado por médico para compor propostas."""
    __tablename__ = "proposal_layouts"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    doctor_id = Column(Integer, ForeignKey("doctors.id"), nullable=True)
    name = Column(String(200), nullable=False)
    file_path = Column(String(500), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization")
    doctor = relationship("Doctor", back_populates="layouts")


class Proposal(Base):
    """Registro histórico de uma proposta gerada (PDF) para um orçamento."""
    __tablename__ = "proposals"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    budget_id = Column(Integer, ForeignKey("budgets.id"), nullable=False)
    pdf_path = Column(String(500), nullable=False)
    version = Column(Integer, default=1)
    layout_id = Column(Integer, ForeignKey("proposal_layouts.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization")
    budget = relationship("Budget", back_populates="proposals")
    layout = relationship("ProposalLayout")


class Suggestion(Base):
    """Sugestões enviadas pelos usuários sobre o sistema."""
    __tablename__ = "suggestions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    text = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User")
    organization = relationship("Organization")
