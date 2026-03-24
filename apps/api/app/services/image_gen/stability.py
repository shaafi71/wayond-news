from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Optional, Literal

import requests


class StabilityError(RuntimeError):
    pass


@dataclass
class ImageResult:
    bytes: bytes
    provider: str
    ref: str


class StabilityImageProvider:
    def __init__(
        self,
        api_key: str,
        variant: Literal["core", "ultra", "sd3"] = "core",
        aspect_ratio: str = "1:1",
        output_format: Literal["png", "jpeg", "webp"] = "png",
        timeout_s: int = 120,
    ):
        self.api_key = api_key
        self.variant = variant
        self.aspect_ratio = aspect_ratio
        self.output_format = output_format
        self.timeout_s = timeout_s

    def generate(
        self,
        prompt: str,
        negative_prompt: Optional[str] = None,
        seed: Optional[int] = None,
    ) -> ImageResult:
        if not self.api_key:
            raise StabilityError("STABILITY_API_KEY is not set")

        endpoint = f"https://api.stability.ai/v2beta/stable-image/generate/{self.variant}"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "image/*",
        }

        files = {
            "prompt": (None, prompt),
            "aspect_ratio": (None, self.aspect_ratio),
            "output_format": (None, self.output_format),
        }
        if negative_prompt:
            files["negative_prompt"] = (None, negative_prompt)
        if seed is not None:
            files["seed"] = (None, str(seed))

        r = requests.post(endpoint, headers=headers, files=files, timeout=self.timeout_s)
        if r.status_code != 200:
            raise StabilityError(f"Stability failed {r.status_code}: {r.text}")

        return ImageResult(
            bytes=r.content,
            provider="stability",
            ref=f"{self.variant}|{self.aspect_ratio}|{self.output_format}",
        )


def provider_from_env() -> StabilityImageProvider:
    api_key = os.getenv("STABILITY_API_KEY", "").strip()
    variant = os.getenv("STABILITY_VARIANT", "core").strip().lower()
    aspect_ratio = os.getenv("STABILITY_ASPECT_RATIO", "1:1").strip()
    output_format = os.getenv("STABILITY_OUTPUT_FORMAT", "png").strip().lower()
    timeout_s = int(os.getenv("STABILITY_TIMEOUT_S", "120"))

    if variant not in ("core", "ultra", "sd3"):
        variant = "core"
    if output_format not in ("png", "jpeg", "webp"):
        output_format = "png"

    return StabilityImageProvider(
        api_key=api_key,
        variant=variant,  # type: ignore[arg-type]
        aspect_ratio=aspect_ratio,
        output_format=output_format,  # type: ignore[arg-type]
        timeout_s=timeout_s,
    )
