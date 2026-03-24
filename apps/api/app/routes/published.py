"""Published posts management (PostgreSQL)."""
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from sqlalchemy import desc
from datetime import datetime, timezone
import logging

from app.db.session import get_db
from app.db.models import Post

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/published", tags=["published"])


def _s(p: Post) -> dict:
    from app.routes.dashboard import _serialize
    return _serialize(p)


@router.get("/posts")
def list_published(limit: int = 150, db: Session = Depends(get_db)):
    posts = db.query(Post).filter(
        Post.status.in_(["posted", "published"])
    ).order_by(desc(Post.published_at)).limit(limit).all()
    return [_s(p) for p in posts]


@router.get("/insights/{post_id}")
async def get_insights(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    # Would fetch live insights from Meta/Twitter APIs
    return {"post_id": post_id, "insights": {}, "message": "Insights API integration pending"}


@router.delete("/posts/{post_id}/platform/{platform}")
async def delete_from_platform(post_id: str, platform: str, content_type: str = "feed",
                               db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    # Would call platform delete API here
    platforms = p.platforms or {}
    if platform in platforms:
        platforms[platform]["status"] = "deleted"
        p.platforms = platforms
        p.updated_at = datetime.now(timezone.utc)
        db.commit()
    return {"ok": True}


@router.delete("/posts/{post_id}")
def delete_published(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    db.delete(p)
    db.commit()
    return {"ok": True}
