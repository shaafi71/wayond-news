import os
from celery import Celery
from celery.schedules import crontab
from app.core.config import settings

celery_app = Celery("fydblock", broker=settings.REDIS_URL, backend=settings.REDIS_URL,
                     include=["app.workers.tasks"])

_H1 = int(os.getenv("PIPELINE_HOUR_1", "9"))
_H2 = int(os.getenv("PIPELINE_HOUR_2", "13"))
_H3 = int(os.getenv("PIPELINE_HOUR_3", "19"))

celery_app.conf.update(
    task_serializer="json", accept_content=["json"], result_serializer="json",
    timezone="Asia/Dubai", enable_utc=True,
    task_acks_late=True, worker_prefetch_multiplier=1,
    beat_max_loop_interval=30, result_expires=3600,
    beat_schedule_filename="/tmp/celerybeat-schedule",
)

celery_app.conf.beat_schedule = {
    "fetch-morning": {
        "task": "app.workers.tasks.fetch_and_generate_posts",
        "schedule": crontab(hour=_H1, minute=0), "args": ("morning",),
    },
    "fetch-afternoon": {
        "task": "app.workers.tasks.fetch_and_generate_posts",
        "schedule": crontab(hour=_H2, minute=0), "args": ("afternoon",),
    },
    "fetch-evening": {
        "task": "app.workers.tasks.fetch_and_generate_posts",
        "schedule": crontab(hour=_H3, minute=0), "args": ("evening",),
    },
    "publish-scheduled": {
        "task": "app.workers.tasks.publish_scheduled_posts",
        "schedule": crontab(minute="*/2"),
    },
}
