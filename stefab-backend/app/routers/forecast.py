from typing import List
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy.orm import Session
import uuid

from app.database import get_db
from app.models.machine import Machine
from app.models.user import User, UserRole
from app.models.audit import AuditLog
from app.schemas.forecast import ForecastResponse, ModelComparisonItem, RetrainResponse
from app.services.forecast_service import run_forecast_for_machine, get_all_model_comparisons
from app.services.cache_service import invalidate_cache_pattern
from app.utils.auth import get_current_user, require_role

router = APIRouter(prefix="/forecast", tags=["Demand Forecasting & ML"])


def retrain_all_machines_task(db_factory):
    """Background task to train and cache ML models for all active machines."""
    db = db_factory()
    try:
        invalidate_cache_pattern("forecast:*")
        machines = db.query(Machine).filter(Machine.is_active == True).all()
        for m in machines:
            try:
                run_forecast_for_machine(m.id, db, forecast_months=5, force_retrain=True)
            except Exception as ex:
                pass
    finally:
        db.close()


@router.get("/comparison", response_model=List[ModelComparisonItem])
def get_model_benchmarks():
    """
    Returns benchmark comparison metrics across Prophet, Random Forest, ARIMA, and LSTM models.
    """
    return get_all_model_comparisons()


@router.get("/{machine_id}", response_model=ForecastResponse)
def get_machine_demand_forecast(machine_id: int, db: Session = Depends(get_db)):
    """
    Get 5-month demand forecast with 88% confidence intervals for a machine.
    Uses Redis caching with 12h TTL for instant sub-millisecond responses.
    """
    try:
        return run_forecast_for_machine(machine_id, db, forecast_months=5)
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(ve))


@router.post("/retrain", response_model=RetrainResponse)
def trigger_model_retraining(
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.PRODUCTION_MANAGER])),
    db: Session = Depends(get_db)
):
    """
    Trigger full background retraining of Prophet and Random Forest models across all machines.
    """
    from app.database import SessionLocal
    task_id = str(uuid.uuid4())

    background_tasks.add_task(retrain_all_machines_task, SessionLocal)

    # Log to audit log
    audit = AuditLog(
        user_id=current_user.id,
        action="RETRAIN_MODELS",
        resource="forecast_models",
        details=f"Retraining triggered in background (Task ID: {task_id})"
    )
    db.add(audit)
    db.commit()

    machines_count = db.query(Machine).filter(Machine.is_active == True).count()

    return RetrainResponse(
        task_id=task_id,
        status="queued",
        message="Model retraining dispatched to background worker. Redis cache will be refreshed upon completion.",
        models_evaluated=machines_count * 2
    )
