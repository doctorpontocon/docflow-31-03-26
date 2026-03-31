from fastapi import APIRouter

from .endpoints import login, budgets, interactions, kpis, crm, calendar, ai
from .endpoints import pipelines, reports, checklists
from .endpoints import doctors, budget_options, procedure_templates, proposal_layouts
from .endpoints import suggestions

api_router = APIRouter()
api_router.include_router(login.router, prefix="/login", tags=["login"])
api_router.include_router(budgets.router, prefix="/budgets", tags=["budgets"])
api_router.include_router(interactions.router, prefix="/interactions", tags=["crm"])
api_router.include_router(kpis.router, prefix="/kpis", tags=["kpis"])
api_router.include_router(crm.router, prefix="/crm", tags=["crm-stages"])
api_router.include_router(pipelines.router, prefix="/pipelines", tags=["pipelines"])
api_router.include_router(reports.router, prefix="/reports", tags=["reports"])
api_router.include_router(checklists.router, prefix="/checklists", tags=["checklists"])
api_router.include_router(calendar.router, prefix="/calendar", tags=["calendar"])
api_router.include_router(ai.router, prefix="/ai", tags=["ai"])
# V3: Aba de Orçamento
api_router.include_router(doctors.router, prefix="/doctors", tags=["doctors"])
api_router.include_router(budget_options.router, prefix="/budgets", tags=["budget-options"])
api_router.include_router(procedure_templates.router, prefix="/procedure-templates", tags=["procedure-templates"])
api_router.include_router(proposal_layouts.router, prefix="/proposal-layouts", tags=["proposal-layouts"])
api_router.include_router(suggestions.router, prefix="/suggestions", tags=["suggestions"])
