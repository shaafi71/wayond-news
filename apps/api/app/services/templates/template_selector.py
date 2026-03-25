from __future__ import annotations
import json, logging, os
from typing import Optional, List
from app.services.templates.base_template import BaseTemplate, TemplateInputs
from app.services.templates.professional_luxury_template import ProfessionalLuxuryTemplate
from app.services.templates.bold_market_template import BoldMarketTemplate
from app.services.templates.elegant_minimal_template import ElegantMinimalTemplate
from app.services.templates.story_template import StoryTemplate
from app.services.templates.carousel_slide_template import CarouselSlideTemplate
from app.services.templates.split_panel_template import SplitPanelTemplate

logger = logging.getLogger(__name__)


class TemplateSelector:
    def __init__(self):
        self.templates: List[BaseTemplate] = [
            ProfessionalLuxuryTemplate(),
            BoldMarketTemplate(),
            ElegantMinimalTemplate(),
            SplitPanelTemplate(),
        ]
        self.template_map = {t.get_name(): t for t in self.templates}
        self.format_templates = {"story": StoryTemplate(), "carousel_slide": CarouselSlideTemplate()}
        self.template_map.update(self.format_templates)

    def get_template_by_name(self, name: str) -> Optional[BaseTemplate]:
        return self.template_map.get(name)

    def get_all_template_names(self) -> List[str]:
        return list(self.template_map.keys())

    def select_best_template(self, headline: str, ai_suggestion: str = None, sentiment: str = "neutral") -> BaseTemplate:
        if ai_suggestion:
            mapping = {
                "professional": "professional_luxury", "luxury": "professional_luxury",
                "bold": "bold_market", "market": "bold_market", "dramatic": "bold_market",
                "meme": "bold_market", "statistic": "bold_market",
                "elegant": "elegant_minimal", "minimal": "elegant_minimal",
                "clean": "elegant_minimal", "education": "elegant_minimal",
                "split": "split_panel", "panel": "split_panel",
                "highlight": "split_panel", "story": "split_panel",
            }
            name = mapping.get(ai_suggestion.lower())
            if name and name in self.template_map:
                return self.template_map[name]

        scores = [(t, t.is_suitable_for(headline, sentiment)) for t in self.templates]
        scores.sort(key=lambda x: x[1], reverse=True)
        return scores[0][0]

    def llm_select_template(self, headline: str, article_summary: str = "") -> BaseTemplate:
        """Use GPT to pick the best template based on content."""
        try:
            from openai import OpenAI
            client = OpenAI(api_key=os.getenv("OPENAI_API_KEY", ""))
            templates_desc = (
                "1. professional_luxury — for major launches, partnerships, investments, milestones, institutional news\n"
                "2. bold_market — for price surges, crashes, dramatic market moves, alerts, breaking volatility news\n"
                "3. elegant_minimal — for guides, analysis, reports, educational content, trend overviews, calm updates\n"
                "4. split_panel — for strong single-story posts with a key highlight phrase; split photo-top / black-bottom layout"
            )
            resp = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": "Pick the best poster template. Return JSON only."},
                    {"role": "user", "content": f"Headline: {headline}\nSummary: {article_summary[:300]}\n\nTemplates:\n{templates_desc}\n\nReturn: {{\"template\": \"professional_luxury\" or \"bold_market\" or \"elegant_minimal\" or \"split_panel\", \"reason\": \"brief why\"}}"}
                ],
                temperature=0.3, response_format={"type": "json_object"},
            )
            data = json.loads(resp.choices[0].message.content)
            picked = data.get("template", "professional_luxury")
            logger.info(f"LLM template: {picked} — {data.get('reason','')}")
            if picked in self.template_map:
                return self.template_map[picked]
        except Exception as e:
            logger.warning(f"LLM template selection failed: {e}")
        return self.select_best_template(headline)


_singleton = None

def get_template_selector() -> TemplateSelector:
    global _singleton
    if _singleton is None:
        _singleton = TemplateSelector()
    return _singleton


def select_and_render(inputs: TemplateInputs, ai_suggestion: str = None) -> bytes:
    return get_template_selector().select_best_template(inputs.headline, ai_suggestion).render_to_bytes(inputs)

def select_and_render_bytes(inputs: TemplateInputs, ai_suggestion: str = None) -> bytes:
    return select_and_render(inputs, ai_suggestion)
