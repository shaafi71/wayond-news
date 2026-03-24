"""Ingest crypto news from RSS sources — with image extraction."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

import feedparser

from app.services.newsgen.sources import CRYPTO_RSS_SOURCES


@dataclass
class NewsItem:
    source: str
    source_weight: float
    title: str
    url: str
    published_at: datetime
    summary: str = ""
    image_url: Optional[str] = None   # extracted from RSS entry


def _to_dt(entry) -> datetime:
    struct = getattr(entry, "published_parsed", None) or getattr(entry, "updated_parsed", None)
    if struct:
        return datetime(*struct[:6], tzinfo=timezone.utc)
    return datetime.now(timezone.utc)


def _extract_image(entry) -> Optional[str]:
    """Try multiple RSS fields to get an article image URL."""
    # 1. media:content (most common in news feeds)
    media = getattr(entry, "media_content", None)
    if media and isinstance(media, list):
        for m in media:
            url = m.get("url", "")
            if url and _looks_like_image(url):
                return url

    # 2. media:thumbnail
    thumb = getattr(entry, "media_thumbnail", None)
    if thumb and isinstance(thumb, list) and thumb[0].get("url"):
        return thumb[0]["url"]

    # 3. enclosures (podcasts / images)
    for enc in getattr(entry, "enclosures", []):
        url = enc.get("url", "")
        if url and _looks_like_image(url):
            return url

    # 4. og:image / meta image in links
    for link in getattr(entry, "links", []):
        if "image" in link.get("type", ""):
            return link.get("href")

    # 5. First <img> tag in summary/content HTML
    html = ""
    content = getattr(entry, "content", None)
    if content and isinstance(content, list):
        html = content[0].get("value", "")
    if not html:
        html = getattr(entry, "summary", "") or ""

    match = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', html, re.IGNORECASE)
    if match:
        url = match.group(1)
        if _looks_like_image(url):
            return url

    return None


def _looks_like_image(url: str) -> bool:
    url_lower = url.lower().split("?")[0]
    return any(url_lower.endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".webp", ".gif")) \
        or "images" in url_lower or "img" in url_lower or "photo" in url_lower


def _clean_summary(summary: str) -> str:
    """Strip HTML tags from RSS summary."""
    clean = re.sub(r"<[^>]+>", " ", summary or "")
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean[:600]


def fetch_rss_items(max_items_per_source: int = 25) -> list[NewsItem]:
    items: list[NewsItem] = []
    for src in CRYPTO_RSS_SOURCES:
        try:
            feed = feedparser.parse(src.rss_url)
            for entry in (feed.entries or [])[:max_items_per_source]:
                title = (getattr(entry, "title", "") or "").strip()
                url   = (getattr(entry, "link",  "") or "").strip()
                if not title or not url:
                    continue
                summary   = _clean_summary(getattr(entry, "summary", "") or "")
                image_url = _extract_image(entry)
                items.append(NewsItem(
                    source=src.name,
                    source_weight=src.weight,
                    title=title,
                    url=url,
                    published_at=_to_dt(entry),
                    summary=summary,
                    image_url=image_url,
                ))
        except Exception:
            continue
    return items
