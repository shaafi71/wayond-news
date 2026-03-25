"""
Split Panel Template — FydBlock
Hard-split layout: full-bleed photo top half, solid black panel bottom half.

Unique features vs other feed templates:
  • Hard cut (no fade) between photo and black panel
  • Optional circular thumbnail with white border in photo zone (top-right)
  • Date label above the headline
  • Headline is LEFT-ALIGNED (not centred)
  • Inline highlight phrase — last key phrase rendered in a gold rounded-rect
    with black text, continuing on the same line as the final headline words
"""
from __future__ import annotations

import os
from typing import Optional, Set, Tuple

from PIL import Image, ImageDraw

from app.services.templates.base_template import (
    BaseTemplate, TemplateInputs,
    BINAYAH_GOLD, WHITE, BLACK,
)
from app.services.templates.rendering_helpers import (
    load_image_bytes, load_image_path, cover_resize,
    save_poster, image_to_bytes,
    darken_image,
    draw_url,
    load_headline_font, load_body_font,
    resolve_logo_path,
)

# ── Layout constants ──────────────────────────────────────────────────────────
W, H       = 1080, 1350          # Feed 4:5
SPLIT_FRAC = 0.535               # Photo zone = top 53.5 % ≈ 722 px
LEFT_X     = 55                  # Left margin for all text
RIGHT_PAD  = 55                  # Right margin
MAX_TEXT_W = W - LEFT_X - RIGHT_PAD   # 970 px usable text width

# Headline font-size range
FONT_START = 74
FONT_MIN   = 46

# Highlight box geometry
BOX_PAD_X  = 18   # horizontal inner padding of yellow box
BOX_PAD_Y  = 10   # vertical inner padding of yellow box
BOX_RADIUS = 8    # rounded-corner radius
BOX_GAP    = 14   # gap between last white word and yellow box (same-line)

LINE_SPACING = 14  # pixels between headline lines


class SplitPanelTemplate(BaseTemplate):

    # ── Identity ──────────────────────────────────────────────────────────────

    def get_name(self) -> str:
        return "split_panel"

    def is_suitable_for(self, headline: str, sentiment: str = "neutral") -> float:
        hl = headline.lower()
        high = [
            "launch", "partner", "record", "surge", "crash", "boom",
            "announce", "invest", "billion", "million", "milestone",
        ]
        mid = [
            "price", "market", "update", "new", "report",
            "trend", "rise", "growth",
        ]
        score = 0.55
        for w in high:
            if w in hl:
                score = 0.80
                break
        for w in mid:
            if w in hl:
                score = max(score, 0.68)
        if sentiment == "negative":
            score = min(score * 1.1, 1.0)
        return score

    # ── Public render API (matches BaseTemplate contract) ─────────────────────

    def render(self, inputs: TemplateInputs, output_dir: str) -> str:
        """DEPRECATED: use render_to_bytes() instead."""
        bg = self._create_image(inputs)
        return save_poster(bg, output_dir, "split_panel")

    def render_to_bytes(
        self,
        inputs: TemplateInputs,
        format: str = "PNG",
        quality: int = 95,
    ) -> bytes:
        bg = self._create_image(inputs)
        return image_to_bytes(bg, format=format, quality=quality)

    # ── Core rendering ────────────────────────────────────────────────────────

    def _create_image(self, inputs: TemplateInputs) -> Image.Image:
        split_y = int(H * SPLIT_FRAC)   # ≈ 722 px

        # 1. Black canvas (full size)
        bg = Image.new("RGBA", (W, H), (0, 0, 0, 255))

        # 2. Background photo — top zone only (hard crop, no fade)
        if inputs.background_image_bytes:
            photo = cover_resize(
                load_image_bytes(inputs.background_image_bytes), W, split_y
            )
            photo = darken_image(photo, factor=0.78)   # keep photo visible but tame
            bg.paste(photo.convert("RGB"), (0, 0))

        draw = ImageDraw.Draw(bg)

        # 3. Logo — top-left
        logo_path = inputs.logo_path or self._find_logo()
        if logo_path and os.path.exists(logo_path):
            logo = load_image_path(logo_path)
            max_logo_w = 130
            lw, lh = logo.size
            scale = max_logo_w / lw
            logo = logo.resize((int(lw * scale), int(lh * scale)), Image.LANCZOS)
            bg.alpha_composite(logo, (28, 28))

        # 4. Circular secondary thumbnail — top-right of photo zone
        secondary = getattr(inputs, "secondary_image_bytes", None)
        if secondary:
            self._draw_circle_thumbnail(
                bg,
                secondary,
                center=(840, int(split_y * 0.52)),  # vertically centred in photo zone
                radius=115,
                border_width=5,
            )

        # 5. Date label — first element in the black panel
        date_label = getattr(inputs, "date_label", None) or inputs.location_tag
        if date_label:
            date_font = load_body_font(30)
            draw.text(
                (LEFT_X, split_y + 22),
                date_label,
                font=date_font,
                fill=(255, 255, 255, 190),
            )
            headline_y = split_y + 72
        else:
            headline_y = split_y + 44

        # 6. Headline (white, left-aligned) + inline highlight phrase box
        highlight_phrase = getattr(inputs, "highlight_phrase", None)
        self._draw_headline_with_highlight(
            bg,
            draw,
            headline=inputs.headline,
            highlight_phrase=highlight_phrase,
            start_y=headline_y,
        )

        # 7. Thin gold divider line near bottom
        line_y = H - 50
        draw.rectangle(
            [(LEFT_X, line_y), (W - RIGHT_PAD, line_y + 2)],
            fill=BINAYAH_GOLD,
        )

        # 8. Website URL with chain-link prefix — bottom-centred
        self._draw_url_with_icon(bg, inputs.website_url, center_y=H - 25)

        return bg.convert("RGB")

    # ── Circular thumbnail ────────────────────────────────────────────────────

    @staticmethod
    def _draw_circle_thumbnail(
        bg: Image.Image,
        image_bytes: bytes,
        center: Tuple[int, int],
        radius: int,
        border_width: int = 5,
    ) -> None:
        """Composite a circular image crop with a white ring border."""
        thumb = cover_resize(load_image_bytes(image_bytes), radius * 2, radius * 2)

        # Circular mask for the thumbnail
        mask = Image.new("L", (radius * 2, radius * 2), 0)
        ImageDraw.Draw(mask).ellipse(
            (0, 0, radius * 2 - 1, radius * 2 - 1), fill=255
        )
        thumb_rgba = thumb.convert("RGBA")
        thumb_rgba.putalpha(mask)

        # White border ring (slightly larger circle)
        br = radius + border_width
        ring = Image.new("RGBA", (br * 2, br * 2), (0, 0, 0, 0))
        ImageDraw.Draw(ring).ellipse(
            (0, 0, br * 2 - 1, br * 2 - 1),
            fill=(255, 255, 255, 255),
        )
        cx, cy = center
        bg.alpha_composite(ring, (cx - br, cy - br))
        bg.alpha_composite(thumb_rgba, (cx - radius, cy - radius))

    # ── Headline + inline highlight box ───────────────────────────────────────

    def _draw_headline_with_highlight(
        self,
        bg: Image.Image,
        draw: ImageDraw.ImageDraw,
        headline: str,
        highlight_phrase: Optional[str],
        start_y: int,
    ) -> None:
        """
        1. Wrap and draw headline in white, left-aligned.
        2. Append highlight_phrase in a gold rounded-rect (black text),
           inline on the same line as the last headline words if it fits,
           otherwise on a new line starting at LEFT_X.
        """
        # Auto-size font so headline fits in available vertical space
        # Available height: from start_y to (H - 50 [line] - 60 [url area])
        max_h = (H - 50 - 60) - start_y
        font, lines = self._fit_headline(draw, headline, max_h)

        line_h = font.size + LINE_SPACING

        # ── Draw each headline line in white ──────────────────────────────────
        y = start_y
        for line_tokens in lines:
            x = LEFT_X
            space_w = draw.textbbox((0, 0), " ", font=font)[2]
            for i, word in enumerate(line_tokens):
                w_bbox = draw.textbbox((0, 0), word, font=font)
                word_w = w_bbox[2] - w_bbox[0]
                draw.text((x + 2, y + 2), word, font=font, fill=(0, 0, 0, 150))
                draw.text((x, y), word, font=font, fill=WHITE)
                x += word_w
                if i < len(line_tokens) - 1:
                    x += space_w
            y += line_h

        # ── Draw highlight phrase ─────────────────────────────────────────────
        if not highlight_phrase:
            return

        hp_upper = highlight_phrase.strip().upper()
        hp_font  = load_headline_font(font.size)   # same size as headline
        hp_bbox  = draw.textbbox((0, 0), hp_upper, font=hp_font)
        hp_w     = hp_bbox[2] - hp_bbox[0]
        hp_h     = hp_bbox[3] - hp_bbox[1]

        box_w = hp_w + BOX_PAD_X * 2
        box_h = hp_h + BOX_PAD_Y * 2

        # Measure how wide the last headline line was
        last_line_tokens = lines[-1] if lines else []
        space_w = draw.textbbox((0, 0), " ", font=font)[2]
        last_w = (
            sum(draw.textbbox((0, 0), w, font=font)[2] for w in last_line_tokens)
            + space_w * max(0, len(last_line_tokens) - 1)
        )

        # Try to place the box inline (same line as last headline line)
        inline_x    = LEFT_X + last_w + BOX_GAP
        inline_fits = (inline_x + box_w) <= (W - RIGHT_PAD)

        if inline_fits and lines:
            # Same baseline as the last headline line
            last_line_y = y - line_h          # y already advanced past last line
            # Vertically centre the box on the line cap-height
            box_top = last_line_y + (font.size - box_h) // 2
        else:
            # New line — left margin, with a small upward gap reduction
            box_top = y - LINE_SPACING // 2
            inline_x = LEFT_X

        draw.rounded_rectangle(
            [(inline_x, box_top), (inline_x + box_w, box_top + box_h)],
            radius=BOX_RADIUS,
            fill=BINAYAH_GOLD,
        )
        draw.text(
            (inline_x + BOX_PAD_X, box_top + BOX_PAD_Y),
            hp_upper,
            font=hp_font,
            fill=BLACK,
        )

    # ── Font auto-sizing + left-align wrapping ────────────────────────────────

    def _fit_headline(
        self,
        draw: ImageDraw.ImageDraw,
        headline: str,
        max_height: int,
        max_lines: int = 4,
    ) -> Tuple:
        """
        Return (font, lines) where font is the largest font size that keeps
        the wrapped lines within max_height.
        """
        upper = headline.strip().upper()
        tokens = upper.split()

        size = FONT_START
        while size >= FONT_MIN:
            font  = load_headline_font(size)
            lines = self._wrap_left(draw, tokens, font, MAX_TEXT_W, max_lines)
            total_h = len(lines) * (font.size + LINE_SPACING)
            if total_h <= max_height:
                return font, lines
            size -= 2

        font  = load_headline_font(FONT_MIN)
        lines = self._wrap_left(draw, tokens, font, MAX_TEXT_W, max_lines)
        return font, lines

    @staticmethod
    def _wrap_left(
        draw: ImageDraw.ImageDraw,
        tokens: list,
        font,
        max_w: int,
        max_lines: int,
    ) -> list:
        """Greedy left-align word-wrap. Returns list of token-lists per line."""
        lines: list = []
        idx = 0
        while idx < len(tokens) and len(lines) < max_lines:
            cur: list = []
            while idx < len(tokens):
                test = " ".join(cur + [tokens[idx]])
                if draw.textbbox((0, 0), test, font=font)[2] <= max_w:
                    cur.append(tokens[idx])
                    idx += 1
                else:
                    break
            if not cur:          # single oversized token — force it
                cur = [tokens[idx]]
                idx += 1
            lines.append(cur)

        # Ellipsis if content was clipped
        if idx < len(tokens) and lines:
            last = lines[-1][:]
            while True:
                test = " ".join(last) + "..."
                if draw.textbbox((0, 0), test, font=font)[2] <= max_w:
                    lines[-1] = (last + ["..."])
                    break
                if len(last) <= 1:
                    lines[-1] = [last[0][: max(1, len(last[0]) - 3)] + "..."]
                    break
                last = last[:-1]

        return lines

    # ── URL with icon ─────────────────────────────────────────────────────────

    @staticmethod
    def _draw_url_with_icon(
        bg: Image.Image,
        url: str,
        center_y: int,
        font_size: int = 28,
    ) -> None:
        """Centred URL with a small ⊙ link-icon prefix (matches reference image)."""
        draw = ImageDraw.Draw(bg)
        font = load_body_font(font_size)
        text = f"\u29BF {url.strip()}"   # ⦿ chain/link feel
        bb   = draw.textbbox((0, 0), text, font=font)
        tw   = bb[2] - bb[0]
        th   = bb[3] - bb[1]
        x    = (W - tw) // 2
        y    = center_y - th // 2
        draw.text((x, y), text, font=font, fill=(255, 255, 255, 200))

    # ── Logo resolution ───────────────────────────────────────────────────────

    @staticmethod
    def _find_logo() -> Optional[str]:
        return resolve_logo_path("logo.png")
