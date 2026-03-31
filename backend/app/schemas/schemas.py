from pydantic import BaseModel, EmailStr
from typing import Optional, List, Any
from datetime import datetime
from enum import Enum
from decimal import Decimal

# --- Enums ---
class PlanTypeEnum(str, Enum):
    FREE = "free"
    PRO = "pro"
    ENTERPRISE = "enterprise"

class BudgetStatusEnum(str, Enum):
    NEW = "new"
    SENT = "sent"
    NEGOTIATING = "negotiating"
    WAITING = "waiting"
    WON = "won"
    LOST = "lost"

# --- User Schemas ---
class UserBase(BaseModel):
    name: str
    email: EmailStr
    role: str = "doctor"

class UserCreate(UserBase):
    password: str
    organization_name: str # For registration flow
    plan: PlanTypeEnum = PlanTypeEnum.FREE

class UserResponse(UserBase):
    id: int
    organization_id: int
    created_at: datetime
    
    class Config:
        from_attributes = True

# --- Budget Schemas ---
class BudgetBase(BaseModel):
    patient_name: str
    patient_phone: Optional[str] = None
    patient_email: Optional[str] = None
    lead_source: Optional[str] = None
    referral_name: Optional[str] = None
    upsell_from_consultation: bool = False
    procedure_name: str
    doctor_name: Optional[str] = None
    doctor_id: Optional[int] = None
    payment_terms: Optional[str] = None
    validity_days: int = 10
    hospital_name: Optional[str] = None
    observations: Optional[str] = None
    hospital_material: float = 0.0
    anesthetist: float = 0.0
    surgical_team: float = 0.0
    other_costs: float = 0.0
    status: BudgetStatusEnum = BudgetStatusEnum.NEW
    lost_reason: Optional[str] = None
    lost_reason_details: Optional[str] = None
    pipeline_id: Optional[int] = None
    pipeline_stage_id: Optional[int] = None
    checklist_id: Optional[int] = None

class BudgetCreate(BudgetBase):
    pass

class BudgetUpdate(BudgetBase):
    pass

class BudgetResponse(BudgetBase):
    id: int
    organization_id: int
    total_amount: float
    probability_score: int
    created_at: datetime
    closed_at: Optional[datetime] = None
    stage_entered_at: Optional[datetime] = None
    card_sla_hours: Optional[int] = None
    is_archived: bool = False
    surgery_value: Optional[float] = None

    class Config:
        from_attributes = True

# --- Interaction Schemas ---
class InteractionBase(BaseModel):
    channel: str
    note: str

class InteractionCreate(InteractionBase):
    budget_id: int

class InteractionResponse(InteractionBase):
    id: int
    budget_id: int
    created_at: datetime

    class Config:
        from_attributes = True

# --- Auth ---
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

# --- KPIs ---
class KPIs(BaseModel):
    total_budgets: int
    won_budgets: int
    lost_budgets: int
    conversion_rate: float
    total_revenue: float
    lost_revenue: float
    avg_ticket: float
    avg_negotiation_days: float
    overdue_count: int = 0
    avg_days_per_stage: float = 0.0


# --- CRM Stages ---
class CrmStageBase(BaseModel):
    name: str
    order: int = 0
    color: str = "#6B7280"
    sla_hours: Optional[int] = None
    is_won: bool = False
    is_lost: bool = False

class CrmStageCreate(CrmStageBase):
    pass

class CrmStageUpdate(CrmStageBase):
    pass

class CrmStageResponse(CrmStageBase):
    id: int
    organization_id: int
    created_at: datetime

    class Config:
        from_attributes = True


# --- Budget Stage History ---
class BudgetStageHistoryResponse(BaseModel):
    id: int
    budget_id: int
    stage_id: int
    entered_at: datetime
    left_at: Optional[datetime] = None
    duration_hours: Optional[float] = None

    class Config:
        from_attributes = True


# --- CRM V2: Pipelines ---
class PipelineBase(BaseModel):
    name: str
    is_default: bool = False

class PipelineCreate(PipelineBase):
    pass

class PipelineUpdate(BaseModel):
    name: Optional[str] = None
    is_default: Optional[bool] = None

class PipelineResponse(PipelineBase):
    id: int
    organization_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class PipelineStageBase(BaseModel):
    name: str
    order: int = 0
    color: str = "#6B7280"
    sla_hours: Optional[int] = None
    is_won: bool = False
    is_lost: bool = False
    requires_checklist_complete: bool = False

class PipelineStageCreate(PipelineStageBase):
    pipeline_id: int

class PipelineStageUpdate(BaseModel):
    name: Optional[str] = None
    order: Optional[int] = None
    color: Optional[str] = None
    sla_hours: Optional[int] = None
    is_won: Optional[bool] = None
    is_lost: Optional[bool] = None
    requires_checklist_complete: Optional[bool] = None

class PipelineStageResponse(PipelineStageBase):
    id: int
    pipeline_id: int
    organization_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class DealStageHistoryResponse(BaseModel):
    id: int
    budget_id: int
    pipeline_id: int
    stage_id: int
    entered_at: datetime
    left_at: Optional[datetime] = None
    duration_hours: Optional[float] = None

    class Config:
        from_attributes = True


# --- Checklist de Cirurgia ---
class SurgeryChecklistBase(BaseModel):
    name: str
    procedure_name: Optional[str] = None
    is_default: bool = False

class SurgeryChecklistCreate(SurgeryChecklistBase):
    pass

class SurgeryChecklistUpdate(BaseModel):
    name: Optional[str] = None
    procedure_name: Optional[str] = None
    is_default: Optional[bool] = None

class SurgeryChecklistResponse(SurgeryChecklistBase):
    id: int
    organization_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class ChecklistItemBase(BaseModel):
    title: str
    is_required: bool = True
    sort_order: int = 0

class ChecklistItemCreate(ChecklistItemBase):
    checklist_id: int

class ChecklistItemUpdate(BaseModel):
    title: Optional[str] = None
    is_required: Optional[bool] = None
    sort_order: Optional[int] = None

class ChecklistItemResponse(ChecklistItemBase):
    id: int
    checklist_id: int
    organization_id: int

    class Config:
        from_attributes = True


class DealChecklistStatusResponse(BaseModel):
    id: int
    budget_id: int
    checklist_item_id: int
    done: bool
    done_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Reports ---
class ReportsSummaryResponse(BaseModel):
    total_leads: int
    leads_period: int
    won: int
    lost: int
    conversion_rate: float
    total_revenue: float
    lost_revenue: float
    avg_ticket: float

class ReportsConversionResponse(BaseModel):
    by_stage: List[Any] = []
    by_doctor: List[Any] = []
    by_hospital: List[Any] = []

class ReportsRevenueResponse(BaseModel):
    monthly: List[Any] = []
    quarterly: List[Any] = []
    yearly: List[Any] = []

class ReportsPerformanceResponse(BaseModel):
    avg_negotiation_days: float
    avg_days_per_stage: float
    overdue_count: int


# --- Surgery Events ---
class SurgeryEventBase(BaseModel):
    title: str
    patient_name: Optional[str] = None
    procedure_name: Optional[str] = None
    doctor_name: Optional[str] = None
    hospital: Optional[str] = None
    scheduled_at: datetime
    duration_minutes: int = 60
    notes: Optional[str] = None
    status: str = "scheduled"
    event_type: str = "surgery"
    budget_id: Optional[int] = None

class SurgeryEventCreate(SurgeryEventBase):
    pass

class SurgeryEventUpdate(SurgeryEventBase):
    pass

class SurgeryEventResponse(SurgeryEventBase):
    id: int
    organization_id: int
    created_at: datetime

    class Config:
        from_attributes = True


# --- SPIN Selling ---
class SPINReplyRequest(BaseModel):
    patient_message: str
    objection_type: Optional[str] = None  # preco, tempo, medo, comparar, indecisao, outro
    budget_id: Optional[int] = None
    context: Optional[str] = None
    conversation_id: Optional[str] = None

class SPINReplyResponse(BaseModel):
    spin_diagnosis: str = ""
    objection_detected: str
    whatsapp_messages: List[str]
    spin_questions: List[str]
    suggested_next_action: str


# --- CRM Move ---
class BudgetStageMoveRequest(BaseModel):
    stage_id: int
    lost_reason: Optional[str] = None
    lost_reason_details: Optional[str] = None

class OverdueBudgetResponse(BaseModel):
    id: int
    patient_name: str
    procedure_name: str
    total_amount: float
    stage_id: int
    stage_name: str
    stage_entered_at: datetime
    hours_in_stage: float
    sla_hours: int
    overdue_since_hours: float


# --- CRM Tasks ---
class CrmTaskCreate(BaseModel):
    title: str
    due_date: Optional[datetime] = None

class CrmTaskResponse(BaseModel):
    id: int
    budget_id: int
    title: str
    done: bool
    due_date: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


# --- CRM Notes ---
class CrmNoteCreate(BaseModel):
    text: str
    note_type: str = "note"  # note, call, email, whatsapp, meeting

class CrmNoteResponse(BaseModel):
    id: int
    budget_id: int
    text: str
    note_type: str
    created_at: datetime

    class Config:
        from_attributes = True


# --- Budget Detail (com tasks e notes) ---
class BudgetDetail(BudgetResponse):
    stage_id: Optional[int] = None
    stage_entered_at: Optional[datetime] = None
    patient_phone: Optional[str] = None
    patient_email: Optional[str] = None
    lead_source: Optional[str] = None
    referral_name: Optional[str] = None
    upsell_from_consultation: bool = False
    doctor_id: Optional[int] = None
    payment_terms: Optional[str] = None
    validity_days: int = 10
    tasks: List[CrmTaskResponse] = []
    notes: List[CrmNoteResponse] = []

    class Config:
        from_attributes = True


# ─── V3: Aba de Orçamento ────────────────────────────

# ---- Doctor ----

class DoctorBase(BaseModel):
    name: str
    crm_number: Optional[str] = None
    rqe_number: Optional[str] = None
    specialty: Optional[str] = None
    is_active: bool = True

class DoctorCreate(DoctorBase):
    pass

class DoctorUpdate(BaseModel):
    name: Optional[str] = None
    crm_number: Optional[str] = None
    rqe_number: Optional[str] = None
    specialty: Optional[str] = None
    is_active: Optional[bool] = None

class DoctorResponse(DoctorBase):
    id: int
    organization_id: int
    created_at: datetime
    header_image_path: Optional[str] = None
    logo_image_path: Optional[str] = None

    class Config:
        from_attributes = True


class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str

    class Config:
        from_attributes = True


# ---- BudgetItem ----

class BudgetItemBase(BaseModel):
    name: str
    category: str = "custom"
    amount: Optional[Decimal] = None
    show_in_proposal: bool = True
    sort_order: int = 0

class BudgetItemCreate(BudgetItemBase):
    pass

class BudgetItemUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    amount: Optional[Decimal] = None
    show_in_proposal: Optional[bool] = None
    sort_order: Optional[int] = None

class BudgetItemResponse(BudgetItemBase):
    id: int
    option_id: int
    organization_id: int

    class Config:
        from_attributes = True


# ---- BudgetOption ----

class BudgetOptionBase(BaseModel):
    hospital_name: str
    is_selected: bool = False
    notes: Optional[str] = None

class BudgetOptionCreate(BudgetOptionBase):
    pass

class BudgetOptionUpdate(BaseModel):
    hospital_name: Optional[str] = None
    is_selected: Optional[bool] = None
    notes: Optional[str] = None

class BudgetOptionResponse(BudgetOptionBase):
    id: int
    budget_id: int
    organization_id: int
    total_amount: Decimal
    items: List[BudgetItemResponse] = []
    created_at: datetime

    class Config:
        from_attributes = True


# ---- ProcedureTemplateItem ----

class ProcedureTemplateItemBase(BaseModel):
    name: str
    category: str = "custom"
    default_amount: Optional[Decimal] = None
    show_in_proposal: bool = True
    sort_order: int = 0

class ProcedureTemplateItemCreate(ProcedureTemplateItemBase):
    pass

class ProcedureTemplateItemResponse(ProcedureTemplateItemBase):
    id: int
    template_id: int
    organization_id: int

    class Config:
        from_attributes = True


# ---- ProcedureTemplate ----

class ProcedureTemplateBase(BaseModel):
    name: str
    procedure_name: Optional[str] = None

class ProcedureTemplateCreate(ProcedureTemplateBase):
    pass

class ProcedureTemplateUpdate(BaseModel):
    name: Optional[str] = None
    procedure_name: Optional[str] = None

class ProcedureTemplateResponse(ProcedureTemplateBase):
    id: int
    organization_id: int
    created_at: datetime
    template_items: List[ProcedureTemplateItemResponse] = []

    class Config:
        from_attributes = True


# ---- ApplyTemplateRequest ----

class ApplyTemplateRequest(BaseModel):
    budget_option_id: int


# ---- ProposalLayout ----

class ProposalLayoutResponse(BaseModel):
    id: int
    organization_id: int
    doctor_id: Optional[int] = None
    name: str
    file_path: str
    created_at: datetime

    class Config:
        from_attributes = True


# ---- Proposal ----

class ProposalResponse(BaseModel):
    id: int
    budget_id: int
    organization_id: int
    pdf_path: str
    version: int
    layout_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True


# ---- GenerateProposalRequest / Response ----

class GenerateProposalRequest(BaseModel):
    layout_id: Optional[int] = None
    pdf_format: Optional[str] = "print"  # "print" (A4) or "social" (quadrado)

class GenerateProposalResponse(BaseModel):
    proposal_id: int
    pdf_url: str
    stage_moved_to: Optional[str] = None
    message: str = "Proposta gerada com sucesso"
