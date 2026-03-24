import os
import base64
from openai import OpenAI

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def generate_news_background_bytes(prompt: str) -> bytes:
    """
    For gpt-image-1:
    - Do NOT pass response_format (it is not supported)
    - The API returns base64 (b64_json) by default
    """
    r = client.images.generate(
        model="gpt-image-1",
        prompt=prompt,
        size="1024x1024",
        n=1,
        # Optional GPT-image params you CAN use:
        # output_format="png",
        # quality="high",
        # background="opaque",
    )

    # gpt-image-1 always returns base64-encoded images (b64_json)
    b64 = r.data[0].b64_json
    return base64.b64decode(b64)
