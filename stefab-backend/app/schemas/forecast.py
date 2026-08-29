from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel


class ForecastPoint(BaseModel):
    month: str  # e.g., "Aug-26" or "2026-08"
    predicted_qty: int
    lower_bound: int
    upper_bound: int


class ForecastResponse(BaseModel):
    machine_id: int
    machine_code: str
    machine_name: str
    model_used: str
    mape_score: float
    confidence_pct: float
    generated_at: datetime
    points: List[ForecastPoint]
    historical_last_12: List[dict]  # month, quantity


class ModelComparisonItem(BaseModel):
    model_name: str
    model_type: str
    mape: float
    rmse: float
    r2_score: float
    training_time_sec: float
    confidence_score: float
    status: str  # Selected, Runner-up, Available
    strengths: str
    selected_for: str


class RetrainResponse(BaseModel):
    task_id: str
    status: str
    message: str
    models_evaluated: int
