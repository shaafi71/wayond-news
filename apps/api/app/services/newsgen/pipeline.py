import os, logging, uuid, io
from datetime import datetime, timedelta, timezone
from typing import List, Dict
from sqlalchemy.orm import Session

from app.core.config import settings, RENDERS_DIR, NEWSGEN_DEFAULT_ICON_PATH, NEWSGEN_DEFAULT_AVATAR_PATH, NEWSGEN_WEBSITE_URL
from app.db.models import Post, ScoredArticle
from app.services.newsgen.ingest import fetch_rss_items, NewsItem
from app.services.newsgen.dedupe_rank import dedupe, rank_top

logger = logging.getLogger(__name__)


def _load_local_bytes(path: str) -> bytes | None:
    try:
        with open(path, "rb") as f:
            return f.read()
    except Exception:
        return None


def _save_local(img_bytes: bytes, prefix: str = "img", ext: str = "png") -> str:
    os.makedirs(RENDERS_DIR, exist_ok=True)
    fname = f"{prefix}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.{ext}"
    path = os.path.join(RENDERS_DIR, fname)
    with open(path, "wb") as f:
        f.write(img_bytes)
    return f"/storage/renders/{fname}"


def _generate_gradient_background(width: int = 1080, height: int = 1080) -> bytes:
    try:
        from PIL import Image, ImageDraw
        import random
        img = Image.new("RGB", (width, height))
        draw = ImageDraw.Draw(img)
        palettes = [[(5,15,10),(0,40,25)],[(5,10,20),(0,20,50)],[(10,5,20),(30,0,60)]]
        top_c, bot_c = random.choice(palettes)
        for y in range(height):
            t = y / height
            r = int(top_c[0] + (bot_c[0]-top_c[0]) * t)
            g = int(top_c[1] + (bot_c[1]-top_c[1]) * t)
            b = int(top_c[2] + (bot_c[2]-top_c[2]) * t)
            draw.line([(0,y),(width,y)], fill=(r,g,b))
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()
    except Exception:
        return None


def _already_used(db: Session, url: str) -> bool:
    return db.query(Post).filter(Post.source_url == url).first() is not None


def fetch_and_score(db: Session, days_back: int = 7) -> dict:
    items = fetch_rss_items(max_items_per_source=25)
    cutoff = datetime.now(timezone.utc) - timedelta(days=days_back)
    items = [it for it in items if it.published_at >= cutoff]
    items = dedupe(items)
    saved = 0
    for it in items:
        if db.query(ScoredArticle).filter(ScoredArticle.url == it.url).first():
            continue
        db.add(ScoredArticle(
            url=it.url, title=it.title, content=it.summary,
            source=it.source, published_date=it.published_at.isoformat(),
            relevance=it.source_weight * 10, final_score=it.source_weight * 10,
            decision="approved" if it.source_weight >= 1.0 else "pending",
            headline_suggestion=it.title,
        ))
        saved += 1
    db.commit()
    return {"fetched": len(items), "saved": saved}


def run_pipeline(db: Session, slot: str = "morning", num_posts: int = 3) -> dict:
    items = fetch_rss_items(max_items_per_source=25)
    items = dedupe(items)
    ranked = rank_top(items, top_k=20)
    fresh = [it for it in ranked if not _already_used(db, it.url)][:num_posts]
    if not fresh and ranked:
        fresh = ranked[:1]

    run_id = datetime.utcnow().strftime("%Y%m%d_%H%M")
    posts_created = []
    for idx, story in enumerate(fresh):
        try:
            post = _generate_complete_post(db, story, run_id, idx + 1)
            posts_created.append(str(post.id))
        except Exception as e:
            import traceback
            logger.error(f"FAILED for '{story.title}': {e}\n{traceback.format_exc()}")

    return {
        "success": True, "articles_fetched": len(items),
        "posts_created": len(posts_created), "post_ids": posts_created,
        "pipeline_run_id": run_id,
    }


def _generate_complete_post(db: Session, story: NewsItem, run_id: str, rank: int) -> Post:
    from app.services.newsgen.prompt_generator import generate_prompts_for_story
    from app.services.image_gen.stability_provider import StabilityImageProvider

    try:
        prompts = generate_prompts_for_story(story)
        headline = prompts.enhanced_headline or story.title
        green_words = ",".join(prompts.green_keywords) if prompts.green_keywords else ""
        bg_prompt = prompts.background_prompt
    except Exception as e:
        logger.warning(f"Prompt gen failed: {e}")
        headline = story.title
        green_words = ""
        bg_prompt = "dramatic crypto finance dark background, cinematic, no text"

    from app.services.templates.template_selector import get_template_selector
    selector = get_template_selector()
    try:
        chosen_template = selector.llm_select_template(headline, story.summary)
        template_id = chosen_template.get_name()
    except Exception:
        template_id = "professional_luxury"

    bg_bytes = None
    bg_provider = "solid"
    bg_ref = None

    if story.image_url:
        try:
            import requests as _req
            resp = _req.get(story.image_url, timeout=10)
            resp.raise_for_status()
            if len(resp.content) > 5000:
                bg_bytes, bg_provider, bg_ref = resp.content, "rss_image", story.image_url
        except Exception: pass

    if not bg_bytes:
        try:
            bg_bytes = StabilityImageProvider().generate_background(bg_prompt)
            bg_provider, bg_ref = "stability_ai", "stability_core"
        except Exception:
            try:
                from app.services.background import fetch_background_bytes
                bg_bytes, bg_provider, bg_ref = fetch_background_bytes("crypto bitcoin blockchain")
            except Exception:
                bg_bytes, bg_provider = _generate_gradient_background(), "local_gradient"

    # save raw bg for reuse in template changes / story / carousel
    bg_local_path = None
    if bg_bytes:
        bg_local_path = _save_local(bg_bytes, "bg_raw")

    image_path = _render_post_image(headline, bg_bytes, green_words, template_id)

    platforms = {}
    try:
        from app.services.newsgen.post_creator import MultiPlatformPostCreator
        platforms = MultiPlatformPostCreator().generate_all_platforms(
            {"title": story.title, "content": story.summary}, base_headline=headline)
    except Exception as e:
        logger.warning(f"Caption gen failed: {e}")

    post = Post(
        title=story.title, content=story.summary,
        source_url=story.url, source_name=story.source, source_type="SCRAPED",
        headline=headline,
        caption=platforms.get("instagram", {}).get("caption", ""),
        hashtags=",".join(platforms.get("instagram", {}).get("hashtags", [])),
        template_id=template_id,
        background_provider=bg_provider, background_ref=bg_ref,
        background_image_path=bg_local_path,
        green_words=green_words, gold_words=green_words,
        image_path=image_path, image_url=image_path,
        status="draft", post_type="complete", post_format="feed",
        platforms=platforms,
        pipeline_run_id=run_id, pipeline_rank=rank,
        formats_generated={"feed": True},
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    logger.info(f"Created post {post.id} [{template_id}] — {headline[:60]}")
    return post


def _render_post_image(headline: str, bg_bytes: bytes | None, green_words: str, template_id: str) -> str:
    os.makedirs(RENDERS_DIR, exist_ok=True)
    try:
        from app.services.templates.template_selector import get_template_selector
        from app.services.templates.base_template import TemplateInputs

        gold_set = set(filter(None, green_words.split(","))) if green_words else set()
        inputs = TemplateInputs(
            headline=headline, website_url=NEWSGEN_WEBSITE_URL,
            gold_words=gold_set, background_image_bytes=bg_bytes,
        )
        selector = get_template_selector()
        template = selector.get_template_by_name(template_id) or selector.select_best_template(headline)
        img_bytes = template.render_to_bytes(inputs)
        from app.services.templates.rendering_helpers import generate_filename
        fname = generate_filename("poster", "png")
        path = os.path.join(RENDERS_DIR, fname)
        with open(path, "wb") as f:
            f.write(img_bytes)
        return f"/storage/renders/{fname}"
    except Exception as e:
        logger.warning(f"Template render failed: {e}, using PosterV2")

    from app.services.poster_renderer_v2 import PosterV2Inputs, render_poster_v2_to_file
    gw = green_words.split(",") if green_words else []
    return render_poster_v2_to_file(PosterV2Inputs(
        headline=headline, website_url=NEWSGEN_WEBSITE_URL,
        green_words=gw, background_image_bytes=bg_bytes,
        icon_logo_path=NEWSGEN_DEFAULT_ICON_PATH,
    ))


def create_post_from_article(db: Session, article: dict) -> Post:
    story = NewsItem(
        source=article.get("source_name", "Manual"), source_weight=1.0,
        title=article["title"], url=article.get("source_url", ""),
        published_at=datetime.now(timezone.utc), summary=article.get("content", ""),
    )
    return _generate_complete_post(db, story, "manual", 1)
