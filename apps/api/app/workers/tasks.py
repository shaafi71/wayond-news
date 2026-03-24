import logging
from datetime import datetime, timezone
from app.workers.celery_app import celery_app
from app.db.session import SessionLocal

logger = logging.getLogger(__name__)


@celery_app.task(name="app.workers.tasks.fetch_and_generate_posts")
def fetch_and_generate_posts(slot: str = "morning") -> dict:
    db = SessionLocal()
    try:
        from app.services.newsgen.pipeline import run_pipeline
        result = run_pipeline(db, slot=slot, num_posts=3)
        logger.info(f"Pipeline {slot}: {result}")
        return result
    except Exception as e:
        import traceback
        logger.error(f"Pipeline failed: {e}\n{traceback.format_exc()}")
        return {"error": str(e)}
    finally:
        db.close()


@celery_app.task(name="app.workers.tasks.publish_scheduled_posts")
def publish_scheduled_posts() -> dict:
    db = SessionLocal()
    try:
        from app.db.models import Post
        from app.services.social_publisher import SocialPublisher
        import asyncio

        now = datetime.now(timezone.utc)
        due = db.query(Post).filter(Post.status == "scheduled", Post.scheduled_at <= now).all()
        published = 0
        for post in due:
            try:
                publisher = SocialPublisher()
                platforms = post.scheduled_platforms or ["instagram", "facebook"]
                caption = post.caption or post.headline or ""
                image_url = post.image_url or post.image_path

                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)
                results = loop.run_until_complete(publisher.publish_to_platforms(
                    platforms=platforms, caption=caption, image_url=image_url, hashtags=[]))
                loop.close()

                post.publish_results = results
                post.status = "posted"
                post.published_at = now
                post.updated_at = now
                published += 1
            except Exception as e:
                post.error_message = str(e)
                post.status = "failed"
                post.updated_at = now
        db.commit()
        return {"published": published, "checked": len(due)}
    finally:
        db.close()
