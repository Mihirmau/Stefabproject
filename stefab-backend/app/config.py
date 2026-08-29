import json
from functools import lru_cache
from typing import List, Union
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Database
    DATABASE_URL: str = "postgresql://stefab_user:stefab_password_2026@localhost:5432/stefab_planning"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20

    # Security & Tokens
    SECRET_KEY: str = "stefab_super_secret_jwt_key_2026_production_grade_change_me_987654321"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Caching
    REDIS_URL: str = "redis://localhost:6379/0"
    FORECAST_CACHE_TTL_SECONDS: int = 43200  # 12 hours

    # App Environment
    APP_ENV: str = "development"
    CORS_ORIGINS: Union[List[str], str] = ["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173"]
    RATE_LIMIT_PER_MINUTE: int = 60

    # Seed Admin User
    SEED_ADMIN_EMAIL: str = "admin@stefab.in"
    SEED_ADMIN_PASSWORD: str = "Admin@Stefab2026!"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            try:
                parsed = json.loads(v)
                if isinstance(parsed, list):
                    return parsed
            except Exception:
                return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return ["*"]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
