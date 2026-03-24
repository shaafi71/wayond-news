from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session
from datetime import datetime, timezone
import os, uuid

from app.db.session import get_db
from app.db.models import Post
from app.core.config import settings, RENDERS_DIR
from app.services.templates.template_selector import get_template_selector

router = APIRouter()


@router.get("")
@router.get("/")
def list_templates():
    selector = get_template_selector()
    return [{"id": name, "name": name.replace("_", " ").title()}
            for name in selector.get_all_template_names()]


@router.get("/{template_id}")
def get_template(template_id: str):
    t = get_template_selector().get_template_by_name(template_id)
    if not t:
        raise HTTPException(404)
    return {"id": template_id, "name": template_id.replace("_", " ").title()}


class ReRenderRequest(BaseModel):
    template_id: str
    headline: Optional[str] = None


@router.post("/{post_id}/rerender")
def rerender_with_template(post_id: str, body: ReRenderRequest, db: Session = Depends(get_db)):
    p = db.query(Post).filter(Post.id == post_id).first()
    if not p:
        raise HTTPException(404)

    tmpl = get_template_selector().get_template_by_name(body.template_id)
    if not tmpl:
        raise HTTPException(404, f"Template '{body.template_id}' not found")

    headline = body.headline or p.headline or p.title

    from app.routes.posts import _get_bg_bytes
    bg_bytes = _get_bg_bytes(p)

    from app.services.templates.base_template import TemplateInputs
    inputs = TemplateInputs(
        headline=headline,
        website_url=settings.BRAND_WEBSITE_URL,
        gold_words=set(filter(None, (p.gold_words or "").split(","))),
        background_image_bytes=bg_bytes,
    )
    img_bytes = tmpl.render_to_bytes(inputs)

    os.makedirs(RENDERS_DIR, exist_ok=True)
    fname = f"rerender_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.png"
    path = os.path.join(RENDERS_DIR, fname)
    with open(path, "wb") as f:
        f.write(img_bytes)

    p.template_id = body.template_id
    p.image_path = f"/storage/renders/{fname}"
    p.image_url = p.image_path
    if body.headline:
        p.headline = headline
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "template_id": body.template_id, "image_path": p.image_path}
