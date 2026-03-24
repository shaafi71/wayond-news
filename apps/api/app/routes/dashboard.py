from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Form
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy import func, desc
import logging, os, uuid, json

from app.db.session import get_db
from app.db.models import Post
from app.core.config import settings, STORAGE_DIR, RENDERS_DIR

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


class PostUpdate(BaseModel):
    caption: Optional[str] = None
    hashtags: Optional[List[str]] = None
    status: Optional[str] = None
    scheduled_time: Optional[datetime] = None
    scheduled_at: Optional[str] = None
    scheduled_platforms: Optional[List[str]] = None
    story_status: Optional[str] = None
    carousel_status: Optional[str] = None
    manually_approved: Optional[bool] = None
    approved_at: Optional[str] = None

    class Config:
        extra = "allow"


class GenerateFromArticle(BaseModel):
    title: str
    content: str
    source_url: str = ""
    source_name: str = ""


class ManualImageGeneration(BaseModel):
    custom_prompt: str
    style: str = "luxury"
    platform: str = "instagram_square"


def _serialize(p: Post) -> dict:
    return {
        "id": str(p.id), "_id": str(p.id),
        "title": p.title, "content": p.content,
        "source_url": p.source_url, "source_name": p.source_name,
        "headline": p.headline, "caption": p.caption,
        "hashtags": p.hashtags.split(",") if p.hashtags and isinstance(p.hashtags, str) else (p.hashtags or []),
        "status": p.status, "post_type": p.post_type, "post_format": p.post_format,
        "template_id": p.template_id,
        "image_path": p.image_path, "image_url": p.image_url,
        "final_image_path": p.final_image_path,
        "background_provider": p.background_provider,
        "background_image_path": p.background_image_path,
        "confidence_score": p.confidence_score, "relevance_score": p.relevance_score,
        "ai_score": p.ai_score, "ai_reasoning": p.ai_reasoning,
        "platforms": p.platforms or {},
        "carousel_slides": p.carousel_slides,
        "story_image_url": p.story_image_url,
        "formats_generated": p.formats_generated,
        "green_words": p.green_words, "gold_words": p.gold_words,
        "scheduled_at": p.scheduled_at.isoformat() if p.scheduled_at else None,
        "published_at": p.published_at.isoformat() if p.published_at else None,
        "posting_time": p.posting_time.isoformat() if p.posting_time else None,
        "pipeline_run_id": p.pipeline_run_id, "pipeline_rank": p.pipeline_rank,
        "manually_approved": p.manually_approved, "auto_approved": p.auto_approved,
        "scheduled_items": p.scheduled_items,
        "scheduled_platforms": p.scheduled_platforms,
        "error_message": p.error_message,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }


def _save_local(img_bytes: bytes, prefix: str = "img") -> str:
    os.makedirs(RENDERS_DIR, exist_ok=True)
    fname = f"{prefix}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.png"
    path = os.path.join(RENDERS_DIR, fname)
    with open(path, "wb") as f:
        f.write(img_bytes)
    return f"/storage/renders/{fname}"


@router.get("/stats")
def dashboard_stats(db: Session = Depends(get_db)):
    total = db.query(func.count(Post.id)).scalar() or 0
    drafts = db.query(func.count(Post.id)).filter(Post.status == "draft").scalar() or 0
    approved = db.query(func.count(Post.id)).filter(Post.status == "approved").scalar() or 0
    posted = db.query(func.count(Post.id)).filter(Post.status == "posted").scalar() or 0
    scheduled = db.query(func.count(Post.id)).filter(Post.status == "scheduled").scalar() or 0
    today = datetime.now(timezone.utc).date()
    today_count = db.query(func.count(Post.id)).filter(func.date(Post.created_at) == today).scalar() or 0
    complete = db.query(func.count(Post.id)).filter(Post.post_type == "complete").scalar() or 0
    return {
        "total_posts": total, "draft_posts": drafts, "approved_posts": approved,
        "published_posts": posted, "scheduled_posts": scheduled,
        "posts_today": today_count, "complete_posts": complete, "basic_posts": total - complete,
    }


@router.get("/posts")
def dashboard_posts(status: str = None, limit: int = 12, skip: int = 0, db: Session = Depends(get_db)):
    q = db.query(Post)
    if status:
        q = q.filter(Post.status == status)
    total = q.count()
    posts = q.order_by(desc(Post.created_at)).offset(skip).limit(limit).all()
    return {"posts": [_serialize(p) for p in posts], "total": total}


@router.patch("/posts/{post_id}")
def update_dashboard_post(post_id: str, body: PostUpdate, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    if body.caption is not None:
        p.caption = body.caption
    if body.hashtags is not None:
        p.hashtags = ",".join(body.hashtags) if isinstance(body.hashtags, list) else body.hashtags
    if body.status is not None:
        p.status = body.status
    if body.manually_approved is not None:
        p.manually_approved = body.manually_approved
    if body.scheduled_at is not None:
        try:
            p.scheduled_at = datetime.fromisoformat(body.scheduled_at.replace("Z", "+00:00"))
        except Exception:
            pass
    if body.scheduled_platforms is not None:
        p.scheduled_platforms = body.scheduled_platforms
        flag_modified(p, "scheduled_platforms")
    if body.story_status is not None:
        fg = dict(p.formats_generated or {})
        fg["story_status"] = body.story_status
        p.formats_generated = fg
        flag_modified(p, "formats_generated")
    if body.carousel_status is not None:
        fg = dict(p.formats_generated or {})
        fg["carousel_status"] = body.carousel_status
        p.formats_generated = fg
        flag_modified(p, "formats_generated")
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/generate-from-article")
def generate_from_article(body: GenerateFromArticle, db: Session = Depends(get_db)):
    from app.services.newsgen.pipeline import create_post_from_article
    post = create_post_from_article(db, body.dict())
    return {"ok": True, "post_id": str(post.id)}


@router.post("/posts/{post_id}/regenerate-image")
def regenerate_image(post_id: str, body: ManualImageGeneration, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    bg_bytes = None
    try:
        from app.services.image_gen.stability_provider import StabilityImageProvider
        bg_bytes = StabilityImageProvider().generate_background(body.custom_prompt)
    except Exception as e:
        logger.warning(f"Stability regen: {e}")
        try:
            from app.services.background import fetch_background_bytes
            bg_bytes, _, _ = fetch_background_bytes("crypto finance abstract")
        except Exception: pass

    if bg_bytes:
        p.background_image_path = _save_local(bg_bytes, "bg_regen")

    from app.services.newsgen.pipeline import _render_post_image
    p.image_path = _render_post_image(p.headline or p.title, bg_bytes, p.gold_words or "", p.template_id or "professional")
    p.image_url = p.image_path
    p.background_provider = "stability_ai" if bg_bytes else "fallback"
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize(p)


@router.post("/posts/{post_id}/regenerate-caption")
def regenerate_caption(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    try:
        from openai import OpenAI
        client = OpenAI(api_key=os.getenv("OPENAI_API_KEY", ""))
        resp = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": "Social media caption writer. Return JSON only."},
                {"role": "user", "content": f"Write an Instagram caption for:\nTitle: {p.title}\nContent: {(p.content or '')[:400]}\nReturn: {{\"caption\": \"...\", \"hashtags\": [\"tag1\",...]}}"}
            ],
            temperature=0.8, response_format={"type": "json_object"},
        )
        data = json.loads(resp.choices[0].message.content)
        p.caption = data.get("caption", p.caption)
        if data.get("hashtags"):
            p.hashtags = ",".join(data["hashtags"])
    except Exception as e:
        logger.warning(f"Caption regen: {e}")
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize(p)


@router.post("/posts/{post_id}/regenerate-hashtags")
def regenerate_hashtags(post_id: str, platform: str = "instagram", db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    try:
        from openai import OpenAI
        client = OpenAI(api_key=os.getenv("OPENAI_API_KEY", ""))
        resp = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": "Hashtag generator. Return JSON only."},
                {"role": "user", "content": f"Generate 10-15 {platform} hashtags for: {p.headline or p.title}\nReturn: {{\"hashtags\": [\"tag1\",...]}}"}
            ],
            temperature=0.7, response_format={"type": "json_object"},
        )
        data = json.loads(resp.choices[0].message.content)
        if data.get("hashtags"):
            p.hashtags = ",".join(data["hashtags"])
    except Exception as e:
        logger.warning(f"Hashtag regen: {e}")
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize(p)


@router.post("/posts/{post_id}/rerender-headline")
def rerender_headline(post_id: str, headline: str = Form(...),
                      background_image: UploadFile = File(None), db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    p.headline = headline
    bg_bytes = None
    if background_image:
        bg_bytes = background_image.file.read()
        p.background_image_path = _save_local(bg_bytes, "bg_headline")
    else:
        from app.routes.posts import _get_bg_bytes
        bg_bytes = _get_bg_bytes(p)

    from app.services.newsgen.pipeline import _render_post_image
    p.image_path = _render_post_image(headline, bg_bytes, p.gold_words or "", p.template_id or "professional")
    p.image_url = p.image_path
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize(p)


@router.get("/auto-posts/status")
def auto_posts_status(db: Session = Depends(get_db)):
    pipeline_posts = db.query(Post).filter(
        Post.pipeline_run_id.isnot(None), Post.pipeline_run_id != "",
    ).order_by(desc(Post.created_at)).limit(50).all()
    from collections import defaultdict
    batches = defaultdict(list)
    for p in pipeline_posts:
        batches[p.pipeline_run_id].append(_serialize(p))
    result = []
    for run_id, posts in batches.items():
        posts.sort(key=lambda x: x.get("pipeline_rank") or 99)
        result.append({"run_id": run_id, "posts": posts, "count": len(posts)})
    return {"batches": result[:10], "total_batches": len(result)}


@router.post("/pipeline/{post_id}/approve-and-schedule")
def approve_pipeline_post(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)
    p.manually_approved = True
    p.status = "draft"
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}
