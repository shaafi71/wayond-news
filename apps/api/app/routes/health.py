from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.session import get_db
from app.core.config import settings

router = APIRouter()

@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "healthy", "environment": settings.ENVIRONMENT,
                "database": "connected", "storage": settings.STORAGE_BACKEND}
    except Exception as e:
        return {"status": "unhealthy", "error": str(e)}
