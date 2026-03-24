"""Media proxy for S3 objects."""
import logging
from urllib.parse import unquote
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from app.core.config import settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/media", tags=["media"])


@router.get("/{key:path}")
async def proxy_s3_media(key: str):
    key = unquote(key)
    if not settings.AWS_S3_BUCKET:
        raise HTTPException(503, "S3 not configured")
    try:
        import boto3
        s3 = boto3.client("s3",
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION)
        obj = s3.get_object(Bucket=settings.AWS_S3_BUCKET, Key=key)
        data = obj["Body"].read()
        ct = obj.get("ContentType", "image/png")
        return Response(content=data, media_type=ct,
                        headers={"Cache-Control": "public, max-age=86400"})
    except Exception as e:
        raise HTTPException(404, str(e))
