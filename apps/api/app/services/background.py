from __future__ import annotations
import random
import requests
from app.core.config import PEXELS_API_KEY, UNSPLASH_ACCESS_KEY

def _is_probably_image(data: bytes) -> bool:
    if not data or len(data) < 16:
        return False
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    if data.startswith(b"\xff\xd8\xff"):
        return True
    if data[:4] == b"RIFF" and b"WEBP" in data[8:16]:
        return True
    return False

def fetch_background_bytes(query: str, preferred: str = "auto") -> tuple[bytes, str, str]:
    providers = ["pexels", "unsplash"]
    if preferred in providers:
        providers = [preferred] + [p for p in providers if p != preferred]

    last_err = None
    for p in providers:
        try:
            if p == "pexels":
                if not PEXELS_API_KEY:
                    raise RuntimeError("PEXELS_API_KEY missing")
                return _pexels(query)
            if p == "unsplash":
                if not UNSPLASH_ACCESS_KEY:
                    raise RuntimeError("UNSPLASH_ACCESS_KEY missing")
                return _unsplash(query)
        except Exception as e:
            last_err = e
            continue

    raise RuntimeError(f"Background fetch failed: {last_err}")

def _pexels(query: str) -> tuple[bytes, str, str]:
    url = "https://api.pexels.com/v1/search"
    headers = {"Authorization": PEXELS_API_KEY}
    params = {"query": query, "per_page": 10, "orientation": "square"}
    r = requests.get(url, headers=headers, params=params, timeout=20)
    r.raise_for_status()
    data = r.json()

    photos = data.get("photos", [])
    if not photos:
        raise RuntimeError("No Pexels photos found")

    pick = random.choice(photos)
    src = pick["src"]["large2x"]

    img = requests.get(src, timeout=25)
    img.raise_for_status()

    content = img.content
    if not _is_probably_image(content):
        # show a tiny preview of response to debug (avoid dumping huge)
        preview = content[:120]
        raise RuntimeError(f"Pexels returned non-image payload. First bytes: {preview!r}")

    return content, "pexels", src

def _unsplash(query: str) -> tuple[bytes, str, str]:
    url = "https://api.unsplash.com/search/photos"
    params = {"query": query, "per_page": 10, "orientation": "squarish"}
    headers = {"Authorization": f"Client-ID {UNSPLASH_ACCESS_KEY}"}

    r = requests.get(url, params=params, headers=headers, timeout=20)
    r.raise_for_status()
    data = r.json()

    results = data.get("results", [])
    if not results:
        raise RuntimeError("No Unsplash photos found")

    pick = random.choice(results)
    src = pick["urls"]["regular"]

    img = requests.get(src, timeout=25)
    img.raise_for_status()

    content = img.content
    if not _is_probably_image(content):
        preview = content[:120]
        raise RuntimeError(f"Unsplash returned non-image payload. First bytes: {preview!r}")

    return content, "unsplash", src
