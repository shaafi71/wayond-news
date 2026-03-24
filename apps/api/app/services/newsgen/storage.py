"""Image storage — S3 / Local / Dual."""
import os, logging
import aiofiles
from pathlib import Path
from app.core.config import settings

logger = logging.getLogger(__name__)


class LocalStorage:
    def __init__(self, base_path: str = None):
        self.base_path = base_path or settings.STORAGE_DIR
        Path(self.base_path).mkdir(parents=True, exist_ok=True)

    async def save(self, file_path: str, data: bytes) -> str:
        full_path = os.path.join(self.base_path, file_path)
        Path(os.path.dirname(full_path)).mkdir(parents=True, exist_ok=True)
        async with aiofiles.open(full_path, "wb") as f:
            await f.write(data)
        return f"/storage/{file_path}"


class S3Storage:
    def __init__(self):
        import boto3
        self.s3 = boto3.client("s3",
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION)
        self.bucket = settings.AWS_S3_BUCKET
        self.region = settings.AWS_S3_REGION

    async def save(self, file_path: str, data: bytes) -> str:
        ct = "image/png" if file_path.endswith(".png") else "image/jpeg"
        self.s3.put_object(Bucket=self.bucket, Key=file_path, Body=data,
                           ContentType=ct, ACL="public-read")
        return f"https://{self.bucket}.s3.{self.region}.amazonaws.com/{file_path}"


class DualStorage:
    def __init__(self):
        self.s3 = S3Storage()
        self.local = LocalStorage() if settings.STORAGE_KEEP_LOCAL else None

    async def save(self, file_path: str, data: bytes) -> str:
        url = await self.s3.save(file_path, data)
        if self.local:
            try:
                await self.local.save(file_path, data)
            except Exception:
                pass
        return url


def get_storage():
    backend = settings.STORAGE_BACKEND.lower()
    if backend == "dual":
        return DualStorage()
    elif backend == "s3":
        return S3Storage()
    return LocalStorage()
