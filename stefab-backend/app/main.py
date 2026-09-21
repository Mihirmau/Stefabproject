from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from loguru import logger
import sys

from app.config import settings
from app.middleware.logging_middleware import StructuredLoggingMiddleware
from app.routers import (
    auth_router,
    machines_router,
    orders_router,
    inventory_router,
    forecast_router,
    upload_router,
    system_router,
)
from app.routers.dashboard import router as dashboard_router

# Configure Loguru output
logger.remove()
logger.add(
    sys.stdout,
    colorize=True,
    format="<green>{time:YYYY-MM-DD HH:mm:ss}</green> | <level>{level: <8}</level> | <cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> - <level>{message}</level>",
)

# Setup SlowAPI Limiter
limiter = Limiter(key_func=get_remote_address, default_limits=[f"{settings.RATE_LIMIT_PER_MINUTE}/minute"])

app = FastAPI(
    title="Stefab Smart Demand & Production Planning API",
    description="Production-grade REST API and Machine Learning service for Stefab industrial laundry equipment demand planning, inventory optimization, and BOM requirements.",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# Attach rate limiter to app state
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# 1. Structured Logging Middleware
app.add_middleware(StructuredLoggingMiddleware)

# 2. CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 3. Register API Routers
app.include_router(auth_router)
app.include_router(machines_router)
app.include_router(orders_router)
app.include_router(inventory_router)
app.include_router(forecast_router)
app.include_router(upload_router)
app.include_router(system_router)
app.include_router(dashboard_router)


@app.on_event("startup")
async def on_startup():
    from app.services.cache_service import flush_all_cache
    flush_all_cache()  # Always start fresh — never serve stale cached data after restart
    
    # Extract just the host from DATABASE_URL for readability (hide credentials)
    db_url = settings.DATABASE_URL
    try:
        db_host = db_url.split("@")[-1].split("/")[0]
    except Exception:
        db_host = "unknown"

    logger.info(f"Stefab Smart Planning API v2.0.0 initialized in [{settings.APP_ENV}] mode.")
    logger.info(f"DATABASE HOST: {db_host}  ← confirm this is your Neon PostgreSQL host")


@app.get("/")
def root():
    return {
        "system": "Stefab Smart Demand & Production Planning API",
        "version": "2.0.0",
        "status": "online",
        "documentation": "/docs",
        "health_check": "/health",
    }
