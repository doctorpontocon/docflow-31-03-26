import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from fastapi.staticfiles import StaticFiles
from .api.api_v1.api import api_router
from .core.config import settings
from .db.session import engine, Base
from .models import models
import logging

logger = logging.getLogger(__name__)


def init_db():
    """Inicializa tabelas com proteção contra concorrência no PostgreSQL.

    Observação: em produção o Uvicorn roda com múltiplos workers. Se cada worker
    executar `create_all` ao iniciar, o PostgreSQL pode dar erro ao tentar criar
    tipos ENUM simultaneamente. Usamos advisory lock para serializar essa etapa.
    """

    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            conn.execute(text("SELECT pg_advisory_lock(:k1, :k2)"), {"k1": 28492, "k2": 1731})
            try:
                Base.metadata.create_all(bind=conn)
            finally:
                conn.execute(text("SELECT pg_advisory_unlock(:k1, :k2)"), {"k1": 28492, "k2": 1731})
        return

    # SQLite/local
    Base.metadata.create_all(bind=engine)

# Safe column migrations — add new columns to existing tables without breaking data
def run_column_migrations():
    """Adiciona colunas novas em tabelas existentes sem apagar dados."""
    from sqlalchemy import text
    migrations = [
        # Budget: stage_id e stage_entered_at (V1.1)
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS stage_id INTEGER REFERENCES crm_stages(id)",
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS stage_entered_at TIMESTAMP",
        # Budget: patient_email (V2)
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS patient_email VARCHAR",
        # Budget: campos V3
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS doctor_id INTEGER REFERENCES doctors(id)",
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS payment_terms TEXT",
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS validity_days INTEGER DEFAULT 10",

        # Budget: origem do paciente + upsell (V4)
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS lead_source VARCHAR",
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS referral_name VARCHAR",
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS upsell_from_consultation BOOLEAN DEFAULT FALSE",

        # Doctors: RQE (V3+)
        "ALTER TABLE doctors ADD COLUMN IF NOT EXISTS rqe_number VARCHAR(50)",

        # Budget: SLA por proposta individual (V5)
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS card_sla_hours INTEGER",

        # Budget: valor do orçamento enviado ao paciente
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS surgery_value REAL",

        # Budget: arquivamento (V2026-03-09)
        "ALTER TABLE budgets ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE",

        # Calendário: arquivamento de eventos (V2026-03-09)
        "ALTER TABLE surgery_events ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE",
    ]
    with engine.connect() as conn:
        for sql in migrations:
            try:
                conn.execute(text(sql))
                conn.commit()
            except Exception as e:
                conn.rollback()
                logger.warning(f"Migration skipped (possibly already exists): {e}")

try:
    init_db()
    run_column_migrations()
except Exception as e:
    logger.warning(f"DB init/migrations skipped: {e}")

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json"
)

# Servir arquivos gerados/enviados (PDFs) em /uploads/
os.makedirs("uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# CORS
origins = [
    "http://localhost:3000",
    "http://localhost:8000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_STR)

@app.get("/")
def root():
    return {"message": "Welcome to doc.flow API"}
