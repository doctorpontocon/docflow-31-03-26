"""Cria o usuário admin padrão no banco SQLite local."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from app.db.session import SessionLocal, Base, engine
from app.models.models import Organization, User, UserRole, PlanType
from passlib.context import CryptContext
from datetime import datetime

Base.metadata.create_all(bind=engine)

pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
db = SessionLocal()

existing = db.query(User).filter(User.email == "admin@surgiflow.com").first()
if existing:
    print("Usuário admin já existe. Nenhuma ação necessária.")
else:
    org = db.query(Organization).filter(Organization.name == "Clinica Demo").first()
    if not org:
        org = Organization(name="Clinica Demo", plan=PlanType.PRO, created_at=datetime.utcnow())
        db.add(org)
        db.flush()

    user = User(
        organization_id=org.id,
        name="Administrador",
        email="admin@surgiflow.com",
        password_hash=pwd_ctx.hash("Admin@123"),
        role=UserRole.ADMIN,
        created_at=datetime.utcnow(),
    )
    db.add(user)
    db.commit()
    print("Usuário admin criado com sucesso!")

db.close()
