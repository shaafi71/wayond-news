"""Poster renderer v2 (FydBlock style)

This renderer generates a 1080x1080 news poster with:
- Background image (cover-fit, no skew)
- Bottom fade + vignette
- Circular avatar with double border (green+white)
- Mixed-color headline (green/white words), max 15 words, max 3 lines
- Website URL at bottom

Designed to be merge-friendly with the existing social automation platform.
"""

from __future__ import annotations

import io
import math
import os
from dataclasses import dataclass
from datetime import datetime
from typing import Iterable, Optional, Sequence, Set, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from app.core.config import RENDERS_DIR


FYD_GREEN = (0, 255, 160, 255)
WHITE = (255, 255, 255, 255)


@dataclass
class PosterV2Inputs:
    headline: str
    website_url: str
    green_words: Sequence[str] = ()
    background_image_bytes: Optional[bytes] = None
    avatar_image_bytes: Optional[bytes] = None
    icon_logo_path: Optional[str] = None  # local path (inside container)


def _open_rgba(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data)).convert("RGBA")


def _cover_resize(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Resize without skew (CSS cover) then center-crop."""
    src_w, src_h = img.size
    src_ratio = src_w / src_h
    tgt_ratio = target_w / target_h

    if src_ratio > tgt_ratio:
        # wider: fit height, crop width
        scale = target_h / src_h
        new_w = int(src_w * scale)
        new_h = target_h
        resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
        left = (new_w - target_w) // 2
        return resized.crop((left, 0, left + target_w, target_h))
    else:
        # taller: fit width, crop height
        scale = target_w / src_w
        new_w = target_w
        new_h = int(src_h * scale)
        resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
        top = (new_h - target_h) // 2
        return resized.crop((0, top, target_w, top + target_h))


def _apply_bottom_fade(img: Image.Image, fade_height_ratio: float = 0.52) -> Image.Image:
    w, h = img.size
    fade_h = int(h * fade_height_ratio)

    gradient = Image.new("L", (1, fade_h), 0)
    for y in range(fade_h):
        alpha = int(255 * (y / (fade_h - 1)))
        gradient.putpixel((0, y), alpha)

    gradient = gradient.resize((w, fade_h))
    overlay = Image.new("RGBA", (w, fade_h), (0, 0, 0, 255))
    overlay.putalpha(gradient)

    out = img.copy()
    out.paste(overlay, (0, h - fade_h), overlay)
    return out


def _apply_vignette(img: Image.Image, strength: float = 0.70, blur: int = 70) -> Image.Image:
    w, h = img.size
    mask = Image.new("L", (w, h), 0)

    cx, cy = w / 2, h / 2
    max_dist = math.sqrt(cx * cx + cy * cy)

    # 1080x1080 is OK with this simple loop for MVP.
    for y in range(h):
        for x in range(w):
            dist = math.sqrt((x - cx) ** 2 + (y - cy) ** 2)
            v = dist / max_dist
            alpha = int(255 * (v ** 1.6) * strength)
            mask.putpixel((x, y), alpha)

    mask = mask.filter(ImageFilter.GaussianBlur(blur))
    vignette = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    vignette.putalpha(mask)

    out = img.copy()
    out.alpha_composite(vignette)
    return out


def _load_font(size: int) -> ImageFont.FreeTypeFont:
    """Prefer repo fonts; fallback to system font."""
    candidates = [
        "/app/assets/fonts/Montserrat-SemiBold.ttf",
        "/app/assets/fonts/Anton-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def _normalize_headline(headline: str, max_words: int = 15) -> str:
    words = headline.strip().split()
    if len(words) > max_words:
        words = words[:max_words]
    return " ".join(words).upper()


def _wrap_tokens_max_lines(
    draw: ImageDraw.ImageDraw,
    tokens: Sequence[str],
    font: ImageFont.FreeTypeFont,
    max_w: int,
    max_lines: int = 3,
) -> list[list[str]]:
    lines: list[list[str]] = []
    idx = 0
    for _ in range(max_lines):
        if idx >= len(tokens):
            break
        cur: list[str] = []
        while idx < len(tokens):
            t = tokens[idx]
            test = " ".join(cur + [t]) if cur else t
            tw = draw.textbbox((0, 0), test, font=font)[2]
            if tw <= max_w:
                cur.append(t)
                idx += 1
            else:
                break
        if not cur:
            cur = [tokens[idx]]
            idx += 1
        lines.append(cur)

    # If overflow, truncate last line with ellipsis
    if idx < len(tokens) and lines:
        ell = "..."
        last = lines[-1]
        while True:
            test = " ".join(last + [ell])
            tw = draw.textbbox((0, 0), test, font=font)[2]
            if tw <= max_w:
                lines[-1] = last + [ell]
                break
            if len(last) <= 1:
                lines[-1] = [last[0][: max(1, len(last[0]) - 3)] + "..."]
                break
            last = last[:-1]

    return lines


def _fit_font_for_tokens(
    base: Image.Image,
    tokens: Sequence[str],
    box: Tuple[int, int, int, int],
    start_size: int = 86,
    min_size: int = 26,
    line_spacing: int = 14,
    max_lines: int = 3,
) -> tuple[ImageFont.FreeTypeFont, list[list[str]]]:
    draw = ImageDraw.Draw(base)
    x1, y1, x2, y2 = box
    max_w = x2 - x1
    max_h = y2 - y1

    size = start_size
    while size >= min_size:
        font = _load_font(size)
        lines = _wrap_tokens_max_lines(draw, tokens, font, max_w, max_lines=max_lines)
        total_h = len(lines) * (font.size + line_spacing)
        if total_h <= max_h:
            return font, lines
        size -= 2

    font = _load_font(min_size)
    lines = _wrap_tokens_max_lines(draw, tokens, font, max_w, max_lines=max_lines)
    return font, lines


def _draw_mixed_headline(
    base: Image.Image,
    headline: str,
    box: Tuple[int, int, int, int],
    green_words: Set[str],
    start_font_size: int = 86,
    line_spacing: int = 14,
) -> None:
    draw = ImageDraw.Draw(base)
    tokens = _normalize_headline(headline, max_words=15).split()

    font, lines = _fit_font_for_tokens(
        base, tokens, box, start_size=start_font_size, min_size=26, line_spacing=line_spacing, max_lines=3
    )

    x1, y1, x2, y2 = box
    max_w = x2 - x1
    max_h = y2 - y1
    total_h = len(lines) * (font.size + line_spacing)
    y = y1 + (max_h - total_h) // 2

    for line_tokens in lines:
        space_w = draw.textbbox((0, 0), " ", font=font)[2]
        word_widths = [draw.textbbox((0, 0), w, font=font)[2] for w in line_tokens]
        line_w = sum(word_widths) + space_w * (len(line_tokens) - 1)
        x = x1 + (max_w - line_w) // 2
        for i, w in enumerate(line_tokens):
            color = FYD_GREEN if w in green_words else WHITE
            draw.text((x, y), w, font=font, fill=color)
            x += word_widths[i]
            if i < len(line_tokens) - 1:
                x += space_w
        y += (font.size + line_spacing)


def _circle_avatar_double_border(
    img: Image.Image,
    avatar_size: int = 300,
    inner_border_ratio: float = 0.018,
    outer_border_ratio: float = 0.055,
) -> Image.Image:
    inner = max(2, int(avatar_size * inner_border_ratio))
    outer = max(2, int(avatar_size * outer_border_ratio))

    avatar = _cover_resize(img, avatar_size, avatar_size)
    mask = Image.new("L", (avatar_size, avatar_size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, avatar_size, avatar_size), fill=255)

    circ = Image.new("RGBA", (avatar_size, avatar_size))
    circ.paste(avatar, (0, 0), mask)

    total = avatar_size + 2 * (inner + outer)
    out = Image.new("RGBA", (total, total), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)

    # outer ring (green)
    d.ellipse((0, 0, total, total), fill=FYD_GREEN)
    # inner ring (white)
    inner_box = (outer, outer, total - outer, total - outer)
    d.ellipse(inner_box, fill=WHITE)

    out.paste(circ, (outer + inner, outer + inner), circ)
    return out


def _draw_website_url(base: Image.Image, url_text: str, center_xy=(540, 955), font_size: int = 44) -> None:
    draw = ImageDraw.Draw(base)
    font = _load_font(font_size)
    text = url_text.strip()
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = center_xy[0] - tw // 2
    y = center_xy[1] - th // 2
    draw.text((x, y), text, font=font, fill=WHITE)


def render_poster_v2_to_file(inputs: PosterV2Inputs, output_dir: str = RENDERS_DIR) -> str:
    """Render and save poster, returning local filepath."""
    W, H = 1080, 1080

    if inputs.background_image_bytes:
        bg = _open_rgba(inputs.background_image_bytes)
        bg = _cover_resize(bg, W, H)
    else:
        bg = Image.new("RGBA", (W, H), (11, 15, 23, 255))

    bg = _apply_bottom_fade(bg, fade_height_ratio=0.52)
    bg = _apply_vignette(bg, strength=0.70, blur=70)

    # Avatar (top-right)
    if inputs.avatar_image_bytes:
        person = _open_rgba(inputs.avatar_image_bytes)
        avatar = _circle_avatar_double_border(person, avatar_size=300)
        bg.alpha_composite(avatar, (740, 60))

    # Icon logo (top-left)
    if inputs.icon_logo_path and os.path.exists(inputs.icon_logo_path):
        icon = Image.open(inputs.icon_logo_path).convert("RGBA")
        icon = icon.resize((90, 90), Image.Resampling.LANCZOS)
        bg.alpha_composite(icon, (60, 40))

    # Headline
    green_set = {w.upper() for w in inputs.green_words}
    _draw_mixed_headline(bg, inputs.headline, box=(70, 660, 1010, 900), green_words=green_set)

    # Website URL
    _draw_website_url(bg, inputs.website_url, center_xy=(540, 955), font_size=44)

    os.makedirs(output_dir, exist_ok=True)
    ts = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    safe = abs(hash(inputs.headline)) % 10_000_000
    filename = f"newsgen_v2_{ts}_{safe}.png"
    out_path = os.path.join(output_dir, filename)
    bg.convert("RGB").save(out_path, quality=95)

    # Return URL path served by FastAPI StaticFiles mount (/storage -> STORAGE_DIR)
    try:
        from app.core.config import STORAGE_DIR

        rel = os.path.relpath(out_path, STORAGE_DIR).replace(os.sep, "/")
        return f"/storage/{rel}"
    except Exception:
        return out_path
