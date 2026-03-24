import json
import re
from app.core.config import BRAND_CONFIG_PATH

def _cfg():
    with open(BRAND_CONFIG_PATH, "r", encoding="utf-8") as f:
        return json.load(f)

DEFAULT_REGEX = [
    re.compile(r"\b\d{2,4}x\b", re.I),                 # 50x, 100x
    re.compile(r"will\s+hit\s*\$?\s*\d+", re.I),
    re.compile(r"next\s+target\s*\$?\s*\d+", re.I),
    re.compile(r"\bbuy\s+now\b", re.I),
    re.compile(r"\bsell\s+now\b", re.I),
]

def validate_text(*parts: str) -> tuple[bool, str | None]:
    cfg = _cfg()
    blocked = [p.lower() for p in cfg["content_policy"]["blocked_phrases"]]
    text = "\n".join([p for p in parts if p]).lower()

    for phrase in blocked:
        if phrase and phrase in text:
            return False, f"Blocked phrase: '{phrase}'"

    for rx in DEFAULT_REGEX:
        if rx.search(text):
            return False, f"Blocked pattern: {rx.pattern}"

    return True, None
