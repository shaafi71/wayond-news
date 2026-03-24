"""FydBlock Automation — Merged Configuration."""
import os
from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    DATABASE_URL: str = "postgresql+psycopg://social:social@localhost:5432/social"
    REDIS_URL: str = "redis://localhost:6379/0"
    OPENAI_API_KEY: str = ""
    STABILITY_API_KEY: str = ""
    STABILITY_VARIANT: str = "core"
    STABILITY_ASPECT_RATIO: str = "1:1"
    STABILITY_OUTPUT_FORMAT: str = "png"
    STABILITY_TIMEOUT_S: int = 120
    PEXELS_API_KEY: str = ""
    UNSPLASH_ACCESS_KEY: str = ""
    STORAGE_BACKEND: str = "local"
    STORAGE_DIR: str = "/app/storage"
    STORAGE_KEEP_LOCAL: bool = True
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_S3_BUCKET: str = ""
    AWS_S3_REGION: str = "ap-south-1"
    JWT_SECRET_KEY: str = "CHANGE_THIS_IN_PRODUCTION_USE_A_LONG_RANDOM_STRING"
    META_ACCESS_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_DEFAULT_RECIPIENTS: List[str] = []
    WANOTIFIER_API_KEY: str = ""
    FACEBOOK_PAGE_ID: str = ""
    FACEBOOK_ACCESS_TOKEN: str = ""
    INSTAGRAM_ACCOUNT_ID: str = ""
    INSTAGRAM_ACCESS_TOKEN: str = ""
    LINKEDIN_ACCESS_TOKEN: str = ""
    LINKEDIN_CLIENT_ID: str = ""
    LINKEDIN_CLIENT_SECRET: str = ""
    LINKEDIN_PERSON_URN: str = ""
    LINKEDIN_ORG_URN: str = ""
    X_CONSUMER_KEY: str = ""
    X_CONSUMER_SECRET: str = ""
    X_ACCESS_TOKEN: str = ""
    X_ACCESS_TOKEN_SECRET: str = ""
    X_BEARER_TOKEN: str = ""
    BRAND_CONFIG_PATH: str = "/app/brand_config.json"
    BRAND_NAME: str = "FydBlock"
    BRAND_WEBSITE_URL: str = "fydblock.com"
    NEWSGEN_DEFAULT_ICON_PATH: str = "/app/assets/fydblock logo white.png"
    NEWSGEN_DEFAULT_AVATAR_PATH: str = ""
    FRONTEND_URL: str = ""
    API_BASE_URL: str = ""
    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"]
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True, extra="ignore")

settings = Settings()

# Backward compat aliases
STORAGE_DIR = settings.STORAGE_DIR
RENDERS_DIR = os.path.join(STORAGE_DIR, "renders")
BRAND_CONFIG_PATH = settings.BRAND_CONFIG_PATH
PEXELS_API_KEY = settings.PEXELS_API_KEY
UNSPLASH_ACCESS_KEY = settings.UNSPLASH_ACCESS_KEY
DATABASE_URL = settings.DATABASE_URL
REDIS_URL = settings.REDIS_URL
NEWSGEN_WEBSITE_URL = settings.BRAND_WEBSITE_URL
NEWSGEN_DEFAULT_ICON_PATH = settings.NEWSGEN_DEFAULT_ICON_PATH
NEWSGEN_DEFAULT_AVATAR_PATH = settings.NEWSGEN_DEFAULT_AVATAR_PATH or None
