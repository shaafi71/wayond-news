"""Publishing API — instant publish + scheduling (PostgreSQL)."""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from sqlalchemy.orm import Session
import logging

from app.db.session import get_db
from app.db.models import Post
from app.services.social_publisher import SocialPublisher

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/publishing", tags=["publishing"])


class PublishRequest(BaseModel):
    platforms: List[str]
    whatsapp_recipients: Optional[List[str]] = None


class SinglePublishRequest(BaseModel):
    platform: str
    content_type: str


class ScheduleRequest(BaseModel):
    platforms: List[str]
    scheduled_at: datetime
    whatsapp_recipients: Optional[List[str]] = None


class SingleScheduleRequest(BaseModel):
    platform: str
    content_type: str
    scheduled_at: datetime


@router.post("/{post_id}/publish")
async def publish_now(post_id: str, body: PublishRequest, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)

    publisher = SocialPublisher()
    image_url = p.image_url or p.final_image_path or p.image_path
    caption = p.caption or p.headline or ""
    hashtags = p.hashtags.split(",") if p.hashtags and isinstance(p.hashtags, str) else []

    try:
        results = await publisher.publish_to_platforms(
            platforms=body.platforms, caption=caption,
            image_url=image_url, hashtags=hashtags,
        )
        any_ok = any(r.get("success") for r in results.values())
        now = datetime.now(timezone.utc)
        p.publish_results = results
        if any_ok:
            p.status = "posted"
            p.published_at = now
        p.updated_at = now
        db.commit()
        return {"ok": any_ok, "results": results}
    except Exception as e:
        raise HTTPException(500, str(e))


@router.post("/{post_id}/publish-single")
async def publish_single(post_id: str, body: SinglePublishRequest, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    publisher = SocialPublisher()
    image_url = p.image_url or p.final_image_path or p.image_path
    caption = p.caption or p.headline or ""
    try:
        result = await publisher.publish_single(
            platform=body.platform, content_type=body.content_type,
            caption=caption, image_url=image_url,
        )
        now = datetime.now(timezone.utc)
        p.updated_at = now
        if result.get("success"):
            platforms = p.platforms or {}
            platforms.setdefault(body.platform, {})["status"] = "published"
            platforms[body.platform]["published_at"] = now.isoformat()
            p.platforms = platforms
        db.commit()
        return result
    except Exception as e:
        raise HTTPException(500, str(e))


@router.post("/{post_id}/schedule")
def schedule(post_id: str, body: ScheduleRequest, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    p.status = "scheduled"
    p.scheduled_at = body.scheduled_at
    p.scheduled_platforms = body.platforms
    items = [{"platform": plat, "content_type": "feed", "status": "scheduled",
              "scheduled_at": body.scheduled_at.isoformat()} for plat in body.platforms]
    p.scheduled_items = items
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/{post_id}/schedule-single")
def schedule_single(post_id: str, body: SingleScheduleRequest, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    items = p.scheduled_items or []
    items.append({"platform": body.platform, "content_type": body.content_type,
                  "status": "scheduled", "scheduled_at": body.scheduled_at.isoformat()})
    p.scheduled_items = items
    if p.status != "scheduled":
        p.status = "scheduled"
        p.scheduled_at = body.scheduled_at
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/{post_id}/unschedule")
def unschedule(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    p.status = "draft"
    p.scheduled_at = None
    p.scheduled_items = None
    p.scheduled_platforms = None
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.get("/scheduled")
def get_scheduled(db: Session = Depends(get_db)):
    posts = db.query(Post).filter(Post.status == "scheduled").all()
    from app.routes.dashboard import _serialize
    return [_serialize(p) for p in posts]
