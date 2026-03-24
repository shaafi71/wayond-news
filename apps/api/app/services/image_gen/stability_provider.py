from app.services.image_gen.provider import ImageProvider
from app.services.image_gen.stability import provider_from_env

class StabilityImageProvider(ImageProvider):
    def __init__(self):
        self.client = provider_from_env()
        self.negative = "text, watermark, logo, letters, blurry"

    def generate_background(self, prompt: str) -> bytes:
        return self.client.generate(
            prompt, negative_prompt=self.negative
        ).bytes

    def generate_avatar(self, prompt: str) -> bytes:
        return self.client.generate(
            prompt, negative_prompt=self.negative
        ).bytes
