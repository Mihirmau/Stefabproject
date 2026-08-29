from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    api_version: str
    database_connected: bool
    redis_connected: bool
    timestamp: datetime


class SystemStatusResponse(BaseModel):
    api_status: str
    database_status: str
    redis_status: str
    last_data_sync_time: Optional[datetime] = None
    last_model_training_time: Optional[datetime] = None
    current_model_mape: float
    current_model_accuracy_pct: float
    error_count_last_24h: int
    active_users_last_1h: int
    total_orders_in_db: int
    total_machines_configured: int


class ErrorLogResponse(BaseModel):
    id: int
    level: str
    message: str
    stack_trace: Optional[str] = None
    endpoint: Optional[str] = None
    client_ip: Optional[str] = None
    timestamp: datetime

    class Config:
        from_attributes = True
