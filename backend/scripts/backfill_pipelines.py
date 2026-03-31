from app.db.session import SessionLocal
from app.models.models import Pipeline, PipelineStage, Budget, Organization

def ensure_default_pipeline(db, org_id: int) -> Pipeline:
    pipeline = db.query(Pipeline).filter(
        Pipeline.organization_id == org_id,
        Pipeline.is_default.is_(True),
    ).first()
    if pipeline:
        return pipeline

    pipeline = Pipeline(organization_id=org_id, name="Funil Padrao", is_default=True)
    db.add(pipeline)
    db.flush()

    stages = [
        ("Leads", 0),
        ("Contato Feito", 1),
        ("Orçamento Enviado", 2),
        ("Fechou", 3),
        ("Não Fechou", 4),
    ]
    for name, order in stages:
        db.add(PipelineStage(
            organization_id=org_id,
            pipeline_id=pipeline.id,
            name=name,
            order=order,
            is_won=(name == "Fechou"),
            is_lost=(name == "Não Fechou"),
        ))
    db.commit()
    db.refresh(pipeline)
    return pipeline


def main() -> None:
    db = SessionLocal()
    try:
        org_ids = [row[0] for row in db.query(Organization.id).all()]
        for org_id in org_ids:
            pipeline = ensure_default_pipeline(db, org_id)
            leads_stage = db.query(PipelineStage).filter(
                PipelineStage.pipeline_id == pipeline.id,
                PipelineStage.name == "Leads",
            ).first()
            if not leads_stage:
                continue
            db.query(Budget).filter(
                Budget.organization_id == org_id,
                Budget.pipeline_id.is_(None),
            ).update({
                "pipeline_id": pipeline.id,
                "pipeline_stage_id": leads_stage.id,
            })
            db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    main()
