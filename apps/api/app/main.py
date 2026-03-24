"""FydBlock Social Automation — Main API"""
from contextlib import asynccontextmanager
from pathlib import Path
import logging, os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings, STORAGE_DIR
from app.db.session import engine
from app.db.models import Base
from app.routes import auth, health, dashboard, posts, templates, publishing, media, published, newsgen, news_routes
from app.core.auth_middleware import AuthMiddleware

load_dotenv()
logger = logging.getLogger(__name__)

# Create tables
try:
    Base.metadata.create_all(bind=engine)
except Exception:
    pass

app = FastAPI(title="FydBlock Social Automation API", version="2.0.0")

_cors_origins = settings.CORS_ORIGINS[:]
if settings.FRONTEND_URL:
    _cors_origins.append(settings.FRONTEND_URL.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(AuthMiddleware)

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(health.router)
app.include_router(newsgen.router, prefix="/api/newsgen", tags=["newsgen"])
app.include_router(posts.router, prefix="/api/posts", tags=["posts"])
app.include_router(templates.router, prefix="/api/templates", tags=["templates"])
app.include_router(dashboard.router)
app.include_router(published.router)
app.include_router(publishing.router)
app.include_router(media.router)
app.include_router(news_routes.router, prefix="/api/news", tags=["news"])

os.makedirs(STORAGE_DIR, exist_ok=True)
app.mount("/storage", StaticFiles(directory=STORAGE_DIR), name="storage")

@app.get("/", include_in_schema=False)
async def root():
    return {"service": "FydBlock Social Automation", "status": "running"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8003, reload=True)
