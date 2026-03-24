from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Form
from typing import List, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy import desc
import logging, uuid, os

from app.db.session import get_db
from app.db.models import Post
from app.core.config import settings, RENDERS_DIR

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/posts", tags=["posts"])


def _serialize(p: Post) -> dict:
    return {
        "id": str(p.id), "_id": str(p.id),
        "title": p.title, "content": p.content,
        "source_url": p.source_url, "source_name": p.source_name,
        "headline": p.headline, "caption": p.caption,
        "hashtags": p.hashtags.split(",") if p.hashtags and isinstance(p.hashtags, str) else (p.hashtags or []),
        "status": p.status, "post_type": p.post_type, "post_format": p.post_format or "feed",
        "template_id": p.template_id,
        "image_path": p.image_path, "image_url": p.image_url,
        "final_image_path": p.final_image_path,
        "background_provider": p.background_provider,
        "background_image_path": p.background_image_path,
        "platforms": p.platforms or {},
        "carousel_slides": p.carousel_slides or [],
        "story_image_url": p.story_image_url,
        "formats_generated": p.formats_generated or {"feed": True, "story": False, "carousel": False},
        "green_words": p.green_words, "gold_words": p.gold_words,
        "ai_score": p.ai_score, "ai_reasoning": p.ai_reasoning,
        "scheduled_at": p.scheduled_at.isoformat() if p.scheduled_at else None,
        "published_at": p.published_at.isoformat() if p.published_at else None,
        "error_message": p.error_message,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
        "story_status": (p.formats_generated or {}).get("story_status", "draft"),
        "carousel_status": (p.formats_generated or {}).get("carousel_status", "draft"),
        "recommend_generate_all": bool(p.platforms),
    }


def _save_local(img_bytes: bytes, prefix: str = "img", ext: str = "png") -> str:
    os.makedirs(RENDERS_DIR, exist_ok=True)
    fname = f"{prefix}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.{ext}"
    with open(os.path.join(RENDERS_DIR, fname), "wb") as f:
        f.write(img_bytes)
    return f"/storage/renders/{fname}"


def _resolve_local(storage_url: str) -> str | None:
    if not storage_url:
        return None
    if storage_url.startswith("/storage/"):
        return os.path.join(settings.STORAGE_DIR, storage_url[len("/storage/"):])
    return None


def _read_local(storage_url: str) -> bytes | None:
    path = _resolve_local(storage_url)
    if path and os.path.exists(path):
        with open(path, "rb") as f:
            return f.read()
    return None


def _get_bg_bytes(post: Post) -> bytes | None:
    if post.background_image_path:
        data = _read_local(post.background_image_path)
        if data:
            return data
    url = post.image_url or post.image_path
    if not url:
        return None
    if url.startswith("http"):
        try:
            import requests as _req
            return _req.get(url, timeout=15).content
        except Exception:
            return None
    return _read_local(url)


def _tint_bg(bg_bytes: bytes, slide_index: int) -> bytes:
    """Apply different color treatment per slide for visual variety."""
    try:
        from PIL import Image, ImageEnhance
        import io
        img = Image.open(io.BytesIO(bg_bytes)).convert("RGB")
        if slide_index == 1:
            img = ImageEnhance.Color(img).enhance(0.7)
            img = ImageEnhance.Brightness(img).enhance(0.85)
        elif slide_index == 2:
            img = ImageEnhance.Color(img).enhance(1.3)
            img = ImageEnhance.Contrast(img).enhance(1.15)
            w, h = img.size
            crop = int(w * 0.08)
            img = img.crop((crop, crop, w - crop, h - crop)).resize((w, h))
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()
    except Exception:
        return bg_bytes


@router.get("/")
def list_posts(status: str = None, post_type: str = None, limit: int = 200,
               db: Session = Depends(get_db)):
    q = db.query(Post)
    if status: q = q.filter(Post.status == status)
    if post_type: q = q.filter(Post.post_type == post_type)
    return [_serialize(p) for p in q.order_by(desc(Post.created_at)).limit(limit).all()]


@router.get("/{post_id}")
def get_post(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    return _serialize(p)


@router.patch("/{post_id}")
def update_post(post_id: str, payload: dict, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    allowed = ["headline", "caption", "hashtags", "green_words", "gold_words",
               "status", "template_id", "post_format", "platforms",
               "carousel_slides", "story_image_url", "formats_generated", "scheduled_at"]
    for k in allowed:
        if k in payload:
            val = payload[k]
            if k == "hashtags" and isinstance(val, list):
                val = ",".join(val)
            setattr(p, k, val)
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/{post_id}/approve")
def approve_post(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    p.status = "approved"
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/{post_id}/reject")
def reject_post(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    p.status = "rejected"
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.delete("/{post_id}")
def delete_post(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    db.delete(p)
    db.commit()
    return {"ok": True}


@router.get("/{post_id}/platforms")
def get_platforms(post_id: str, db: Session = Depends(get_db)):
    """Frontend expects full post shape with .platforms, .formats_generated, etc."""
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    return _serialize(p)


@router.patch("/{post_id}/platforms/{platform}")
def update_platform(post_id: str, platform: str, payload: dict, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    if not p.platforms:
        p.platforms = {}
    p.platforms[platform] = {**(p.platforms.get(platform, {})), **payload}
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/{post_id}/generate-platforms")
def generate_platforms(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    from app.services.newsgen.post_creator import MultiPlatformPostCreator
    result = MultiPlatformPostCreator().generate_all_platforms(
        {"title": p.title or "", "content": p.content or ""}, base_headline=p.headline)
    p.platforms = result
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(p)
    return _serialize(p)


@router.post("/{post_id}/generate-story")
def generate_story(post_id: str, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    from app.services.templates.template_selector import get_template_selector
    from app.services.templates.base_template import TemplateInputs

    story_tmpl = get_template_selector().get_template_by_name("story")
    if not story_tmpl:
        raise HTTPException(500, "Story template not found")

    inputs = TemplateInputs(
        headline=p.headline or p.title or "",
        website_url=settings.BRAND_WEBSITE_URL,
        gold_words=set(filter(None, (p.gold_words or "").split(","))),
        background_image_bytes=_get_bg_bytes(p),
    )
    p.story_image_url = _save_local(story_tmpl.render_to_bytes(inputs), "story")
    if not p.formats_generated:
        p.formats_generated = {}
    p.formats_generated["story"] = True
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(p)
    return _serialize(p)


@router.post("/{post_id}/generate-carousel")
def generate_carousel(post_id: str, num_slides: int = 3, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    from app.services.templates.template_selector import get_template_selector
    from app.services.templates.base_template import TemplateInputs

    carousel_tmpl = get_template_selector().get_template_by_name("carousel_slide")
    if not carousel_tmpl:
        raise HTTPException(500, "Carousel template not found")

    bg_bytes = _get_bg_bytes(p)
    slides_data = _gen_carousel_content(
        f"{p.title or ''}\n{p.content or ''}", p.headline or p.title, num_slides)

    slides = []
    for i, sd in enumerate(slides_data):
        slide_bg = _tint_bg(bg_bytes, i) if bg_bytes else None
        inputs = TemplateInputs(
            headline=sd["headline"],
            website_url=settings.BRAND_WEBSITE_URL,
            gold_words=set(filter(None, (p.gold_words or "").split(","))),
            background_image_bytes=slide_bg,
        )
        img = carousel_tmpl.render_slide(
            inputs, slide_number=i+1, total_slides=num_slides,
            slide_caption=sd.get("caption", ""))
        slides.append({
            "slide_number": i+1, "headline": sd["headline"],
            "slide_caption": sd.get("caption", ""),
            "final_image_url": _save_local(img, f"carousel_s{i+1}"),
        })

    p.carousel_slides = slides
    if not p.formats_generated:
        p.formats_generated = {}
    p.formats_generated["carousel"] = True
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(p)
    return _serialize(p)


@router.post("/{post_id}/generate-all")
def generate_all_formats(post_id: str, db: Session = Depends(get_db)):
    generate_story(post_id, db)
    generate_carousel(post_id, 3, db)
    p = db.query(Post).filter(Post.id == post_id).first()
    db.refresh(p)
    return _serialize(p)


@router.post("/{post_id}/upload-image")
def upload_image(post_id: str, image: UploadFile = File(...),
                 gold_words: str = Form(None), green_words: str = Form(None),
                 headline_override: str = Form(None), db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    data = image.file.read()
    ext = os.path.splitext(image.filename)[1] or ".png"
    p.background_image_path = _save_local(data, "bg_upload", ext.lstrip("."))
    from app.services.newsgen.pipeline import _render_post_image
    headline = headline_override or p.headline or p.title
    p.image_path = _render_post_image(headline, data, gold_words or p.gold_words or "", p.template_id or "professional")
    p.image_url = p.image_path
    if gold_words: p.gold_words = gold_words
    if green_words: p.green_words = green_words
    if headline_override: p.headline = headline_override
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize(p)


@router.post("/{post_id}/regenerate")
def regenerate_image(post_id: str, payload: dict, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p: raise HTTPException(404)
    bg_type = payload.get("background_type", "stability_ai")
    prompt = payload.get("ai_prompt") or "dramatic crypto finance background, cinematic, no text"
    headline = payload.get("headline_override") or p.headline or p.title
    bg_bytes = None

    if bg_type == "uploaded" and payload.get("uploaded_image_url"):
        bg_bytes = _read_local(payload["uploaded_image_url"])
        if not bg_bytes:
            try:
                import requests as _req
                bg_bytes = _req.get(payload["uploaded_image_url"], timeout=15).content
            except Exception: pass
    elif bg_type == "stability_ai":
        try:
            from app.services.image_gen.stability_provider import StabilityImageProvider
            bg_bytes = StabilityImageProvider().generate_background(prompt)
        except Exception as e:
            logger.warning(f"Stability regen: {e}")
    else:
        try:
            from app.services.background import fetch_background_bytes
            bg_bytes, _, _ = fetch_background_bytes(payload.get("stock_query") or "crypto finance")
        except Exception: pass

    if bg_bytes:
        p.background_image_path = _save_local(bg_bytes, "bg_regen")

    from app.services.newsgen.pipeline import _render_post_image
    gold = payload.get("gold_words") or p.gold_words or ""
    p.image_path = _render_post_image(headline, bg_bytes, gold, p.template_id or "professional")
    p.image_url = p.image_path
    if payload.get("headline_override"): p.headline = headline
    if payload.get("gold_words"): p.gold_words = gold
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize(p)


def _gen_carousel_content(article_text: str, main_headline: str, num_slides: int = 3) -> list:
    try:
        import json
        from openai import OpenAI
        client = OpenAI(api_key=os.getenv("OPENAI_API_KEY", ""))
        resp = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": "Generate carousel slide content. Return JSON only."},
                {"role": "user", "content": f"Create {num_slides} slides for: {article_text[:600]}\nHeadline: {main_headline}\nReturn: {{\"slides\":[{{\"headline\":\"SHORT (max 8 words)\",\"caption\":\"1-2 sentences\"}}]}}"}
            ],
            temperature=0.7, response_format={"type": "json_object"},
        )
        data = json.loads(resp.choices[0].message.content)
        slides = data if isinstance(data, list) else data.get("slides", [])
        return slides[:num_slides]
    except Exception as e:
        logger.warning(f"Carousel LLM: {e}")
        return [{"headline": main_headline[:50], "caption": "Breaking update"},
                {"headline": "Key Details", "caption": article_text[:100]},
                {"headline": "What's Next?", "caption": "Follow for more"}][:num_slides]
