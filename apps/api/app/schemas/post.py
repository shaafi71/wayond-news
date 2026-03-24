from pydantic import BaseModel
from typing import Optional, List
from uuid import UUID
from datetime import datetime


class PostOut(BaseModel):
    id: UUID
    status: str
    headline: Optional[str] = None
    caption: Optional[str] = None
    hashtags: Optional[str] = None
    template_id: Optional[str] = None
    image_path: Optional[str] = None
    scheduled_at: Optional[datetime] = None
    created_at: Optional[datetime] = None


class ManualDraftRequest(BaseModel):
    input_text: str
    source_url: Optional[str] = None
    template_override: Optional[str] = None
    preferred_provider: str = "auto"
