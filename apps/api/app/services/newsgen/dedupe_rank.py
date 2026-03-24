"""Dedupe + rank news items for daily posting.

MVP: URL canonicalization + title normalization + simple recency scoring.
Later: replace with embeddings-based clustering.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable
from urllib.parse import urlparse, urlunparse

from app.services.newsgen.ingest import NewsItem


def canonical_url(url: str) -> str:
    """Remove query fragments to improve dedupe."""
    try:
        p = urlparse(url)
        return urlunparse((p.scheme, p.netloc, p.path.rstrip("/"), "", "", ""))
    except Exception:
        return url


def normalize_title(title: str) -> str:
    t = title.lower().strip()
    t = re.sub(r"\s+", " ", t)
    return t


def dedupe(items: Iterable[NewsItem]) -> list[NewsItem]:
    seen = set()
    out: list[NewsItem] = []
    for it in items:
        key = (canonical_url(it.url), normalize_title(it.title)[:120])
        if key in seen:
            continue
        seen.add(key)
        out.append(it)
    return out


def score(item: NewsItem, now: datetime | None = None) -> float:
    now = now or datetime.now(timezone.utc)
    age_hours = max(0.0, (now - item.published_at).total_seconds() / 3600.0)
    # Recency dominates. Lower age -> higher score.
    recency = 1.0 / (1.0 + age_hours)
    return (10.0 * recency) + item.source_weight


def rank_top(items: list[NewsItem], top_k: int = 10) -> list[NewsItem]:
    now = datetime.now(timezone.utc)
    return sorted(items, key=lambda x: score(x, now=now), reverse=True)[:top_k]
