"""News search & scored articles (PostgreSQL)."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import desc, func
import logging

from app.db.session import get_db
from app.db.models import ScoredArticle

logger = logging.getLogger(__name__)
router = APIRouter()


class SearchRequest(BaseModel):
    keywords: str
    max_results: int = 10
    days_back: int = 30


@router.post("/search")
def search_news(body: SearchRequest, db: Session = Depends(get_db)):
    kw = f"%{body.keywords.lower()}%"
    results = db.query(ScoredArticle).filter(
        ScoredArticle.title.ilike(kw)
    ).order_by(desc(ScoredArticle.final_score)).limit(body.max_results).all()
    items = [_scored_serialize(a) for a in results]
    return {"articles": items, "count": len(items), "total_in_db": len(items)}


@router.get("/trending")
def trending_news(days_back: int = 7, max_results: int = 60, sort_by: str = "score",
                  db: Session = Depends(get_db)):
    q = db.query(ScoredArticle)
    q = q.order_by(desc(ScoredArticle.final_score) if sort_by == "score" else desc(ScoredArticle.created_at))
    items = [_scored_serialize(a) for a in q.limit(max_results).all()]
    total = db.query(func.count(ScoredArticle.id)).scalar() or 0
    return {"articles": items, "count": len(items), "total_in_db": total}


@router.get("/real-estate")
def real_estate_news(days_back: int = 7, max_results: int = 20, sort_by: str = "score",
                     db: Session = Depends(get_db)):
    q = db.query(ScoredArticle).order_by(desc(ScoredArticle.final_score))
    items = [_scored_serialize(a) for a in q.limit(max_results).all()]
    return {"articles": items, "count": len(items), "total_in_db": len(items)}


@router.get("/scored")
def scored_articles(decision: str = None, sentiment: str = None, category: str = None,
                    geography: str = None, page: int = 1, per_page: int = 20,
                    db: Session = Depends(get_db)):
    q = db.query(ScoredArticle)
    if decision:  q = q.filter(ScoredArticle.decision == decision)
    if sentiment: q = q.filter(ScoredArticle.sentiment_label == sentiment)
    if category:  q = q.filter(ScoredArticle.category == category)
    if geography: q = q.filter(ScoredArticle.geography == geography)
    total = q.count()
    items = q.order_by(desc(ScoredArticle.final_score)).offset((page - 1) * per_page).limit(per_page).all()
    return {"items": [_scored_serialize(a) for a in items], "total": total, "page": page, "per_page": per_page}


@router.get("/scored/stats")
def scored_stats(db: Session = Depends(get_db)):
    total    = db.query(func.count(ScoredArticle.id)).scalar() or 0
    approved = db.query(func.count(ScoredArticle.id)).filter(ScoredArticle.decision == "approved").scalar() or 0
    rejected = db.query(func.count(ScoredArticle.id)).filter(ScoredArticle.decision == "rejected").scalar() or 0
    avg_row  = db.query(func.avg(ScoredArticle.final_score)).scalar()
    avg      = round(float(avg_row), 1) if avg_row else 0.0
    return {"total": total, "approved": approved, "rejected": rejected, "avg_score": avg}


@router.post("/refetch")
def refetch_news(days_back: int = 7, db: Session = Depends(get_db)):
    from app.services.newsgen.pipeline import fetch_and_score
    result  = fetch_and_score(db, days_back=days_back)
    fetched = result.get("fetched", 0)
    saved   = result.get("saved",   0)
    items   = db.query(ScoredArticle).order_by(desc(ScoredArticle.final_score)).limit(60).all()
    total   = db.query(func.count(ScoredArticle.id)).scalar() or 0
    return {
        "ok":       fetched > 0 or total > 0,
        "fetched":  fetched,
        "saved":    saved,
        "count":    total,
        "articles": [_scored_serialize(a) for a in items],
    }


@router.get("/status")
def news_status(db: Session = Depends(get_db)):
    total = db.query(func.count(ScoredArticle.id)).scalar() or 0
    return {"total_articles": total, "status": "ok"}


@router.get("/health")
def news_health():
    return {"status": "ok"}


def _scored_serialize(a: ScoredArticle) -> dict:
    return {
        "id": str(a.id), "url": a.url, "title": a.title,
        "content": (a.content or "")[:500], "source": a.source,
        "published_date": a.published_date,
        "relevance": a.relevance, "sentiment_score": a.sentiment_score,
        "sentiment_label": a.sentiment_label, "geography": a.geography,
        "geography_score": a.geography_score, "recency_score": a.recency_score,
        "final_score": a.final_score, "decision": a.decision,
        "reason": a.reason, "category": a.category,
        "headline_suggestion": a.headline_suggestion,
        "template_suggestion": a.template_suggestion,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }
