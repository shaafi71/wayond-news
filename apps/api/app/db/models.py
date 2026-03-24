import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    String, Text, Boolean, DateTime, Float, Integer,
    ForeignKey, JSON,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.ext.mutable import MutableDict, MutableList


class Base(DeclarativeBase):
    pass


MutableJSON = MutableDict.as_mutable(JSON)
MutableJSONList = MutableList.as_mutable(JSON)


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    last_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Post(Base):
    __tablename__ = "post"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    title: Mapped[str] = mapped_column(Text, nullable=False)
    content: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    published_date: Mapped[str | None] = mapped_column(String(64), nullable=True)
    api_tier: Mapped[str | None] = mapped_column(String(32), nullable=True)

    confidence_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    relevance_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_reasoning: Mapped[str | None] = mapped_column(Text, nullable=True)

    headline: Mapped[str | None] = mapped_column(Text, nullable=True)
    caption: Mapped[str | None] = mapped_column(Text, nullable=True)
    hashtags: Mapped[str | None] = mapped_column(Text, nullable=True)
    full_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    post_format: Mapped[str] = mapped_column(String(16), default="feed")
    platforms: Mapped[dict | None] = mapped_column(MutableJSON, nullable=True)
    carousel_slides: Mapped[list | None] = mapped_column(MutableJSONList, nullable=True)
    story_image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    formats_generated: Mapped[dict | None] = mapped_column(MutableJSON, nullable=True)

    image_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    background_image_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    final_image_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_height: Mapped[int | None] = mapped_column(Integer, nullable=True)

    template_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    background_provider: Mapped[str | None] = mapped_column(String(32), nullable=True)
    background_ref: Mapped[str | None] = mapped_column(Text, nullable=True)
    green_words: Mapped[str | None] = mapped_column(Text, nullable=True)
    gold_words: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)

    status: Mapped[str] = mapped_column(String(16), default="draft")
    post_type: Mapped[str] = mapped_column(String(16), default="basic")
    source_type: Mapped[str | None] = mapped_column(String(16), nullable=True)

    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    posting_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    scheduled_platforms: Mapped[list | None] = mapped_column(MutableJSONList, nullable=True)
    scheduled_items: Mapped[list | None] = mapped_column(MutableJSONList, nullable=True)

    pipeline_run_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    pipeline_rank: Mapped[int | None] = mapped_column(Integer, nullable=True)
    manually_approved: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    manually_created: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    auto_approved: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    publish_results: Mapped[dict | None] = mapped_column(MutableJSON, nullable=True)
    story_publish_results: Mapped[dict | None] = mapped_column(MutableJSON, nullable=True)
    carousel_publish_results: Mapped[dict | None] = mapped_column(MutableJSON, nullable=True)

    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class ScoredArticle(Base):
    __tablename__ = "scored_article"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    url: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    content: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str | None] = mapped_column(String(128), nullable=True)
    published_date: Mapped[str | None] = mapped_column(String(64), nullable=True)
    relevance: Mapped[float | None] = mapped_column(Float, nullable=True)
    sentiment_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    sentiment_label: Mapped[str | None] = mapped_column(String(16), nullable=True)
    geography: Mapped[str | None] = mapped_column(String(32), nullable=True)
    geography_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    recency_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    final_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    decision: Mapped[str | None] = mapped_column(String(16), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    category: Mapped[str | None] = mapped_column(String(32), nullable=True)
    headline_suggestion: Mapped[str | None] = mapped_column(Text, nullable=True)
    template_suggestion: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class PipelineState(Base):
    __tablename__ = "pipeline_state"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    last_fetch_start: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_fetch_end: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    extra: Mapped[dict | None] = mapped_column(MutableJSON, nullable=True)
