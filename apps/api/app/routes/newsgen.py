from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from app.db.session import get_db

router = APIRouter()


@router.post("/run")
def run_pipeline_manual(db: Session = Depends(get_db)):
    from app.services.newsgen.pipeline import run_pipeline
    return run_pipeline(db, num_posts=3)


@router.post("/generate")
def run_full_generate(db: Session = Depends(get_db)):
    from app.services.newsgen.pipeline import run_pipeline
    return run_pipeline(db, num_posts=3)


@router.post("/run-background")
def run_pipeline_bg(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    def _run():
        from app.db.session import SessionLocal
        from app.services.newsgen.pipeline import run_pipeline
        session = SessionLocal()
        try:
            run_pipeline(session, num_posts=3)
        finally:
            session.close()
    background_tasks.add_task(_run)
    return {"ok": True, "message": "Pipeline started in background"}
