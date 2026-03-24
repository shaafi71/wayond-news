"""Multi-platform post creator — AI-powered captions & hashtags."""
import os, json, logging
from typing import Dict, List, Optional
from openai import OpenAI

logger = logging.getLogger(__name__)

PLATFORM_SPECS = {
    "instagram": {"max_caption_chars": 2200, "max_hashtags": 20, "has_hashtags": True},
    "facebook": {"max_caption_chars": 600, "max_hashtags": 8, "has_hashtags": True},
    "twitter": {"max_caption_chars": 245, "max_hashtags": 3, "has_hashtags": True},
    "whatsapp": {"max_caption_chars": 300, "max_hashtags": 0, "has_hashtags": False},
    "threads": {"max_caption_chars": 480, "max_hashtags": 5, "has_hashtags": True},
    "linkedin": {"max_caption_chars": 3000, "max_hashtags": 5, "has_hashtags": True},
}


class MultiPlatformPostCreator:
    def __init__(self):
        api_key = os.getenv("OPENAI_API_KEY", "")
        self.client = OpenAI(api_key=api_key) if api_key else None

    def generate_all_platforms(self, article: Dict, base_headline: str = None) -> Dict:
        if not self.client:
            return self._fallback(article, base_headline)
        try:
            title = article.get("title", "")
            content = article.get("content", "")[:800]
            prompt = f"""Generate social media captions for this article across all platforms.
Article: {title}
Content: {content}

For each platform, generate a caption and hashtags optimized for that platform.
Return JSON: {{"instagram": {{"caption": "...", "hashtags": [...]}}, "facebook": ..., "twitter": ..., "linkedin": ..., "whatsapp": {{"caption": "..."}}, "threads": ...}}
Instagram: engaging, emoji-rich, 5-15 hashtags. Facebook: conversational, 3-5 hashtags. Twitter: punchy, under 240 chars, 2-3 hashtags. LinkedIn: professional, insight-driven. WhatsApp: brief, no hashtags. Threads: casual, 3-5 hashtags."""

            resp = self.client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{"role": "system", "content": "Social media content creator. Return only valid JSON."},
                          {"role": "user", "content": prompt}],
                temperature=0.7, response_format={"type": "json_object"},
            )
            result = json.loads(resp.choices[0].message.content)
            for plat in result:
                result[plat]["status"] = "draft"
            return result
        except Exception as e:
            logger.warning(f"AI caption gen failed: {e}")
            return self._fallback(article, base_headline)

    def _fallback(self, article: Dict, headline: str = None) -> Dict:
        hl = headline or article.get("title", "News Update")
        return {
            "instagram": {"caption": hl, "hashtags": ["crypto", "bitcoin", "fydblock"], "status": "draft"},
            "facebook": {"caption": hl, "hashtags": ["crypto", "news"], "status": "draft"},
            "twitter": {"caption": hl[:240], "hashtags": ["crypto"], "status": "draft"},
            "linkedin": {"caption": hl, "hashtags": ["cryptocurrency", "blockchain"], "status": "draft"},
            "whatsapp": {"caption": hl[:300], "status": "draft"},
            "threads": {"caption": hl, "hashtags": ["crypto", "news"], "status": "draft"},
        }
