from typing import List
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy.orm import Session
from sqlalchemy import func
import uuid

from app.database import get_db
from app.models.machine import Machine
from app.models.user import User, UserRole
from app.models.audit import AuditLog
from app.models.order import Order
from app.models.forecast import ForecastResult
from app.schemas.forecast import ForecastResponse, ForecastSummaryItem, ForecastPoint, ModelComparisonItem, RetrainResponse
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


@router.get("/summary", response_model=List[ForecastSummaryItem])
def get_forecast_summary(db: Session = Depends(get_db)):
    """
    Live cross-machine forecast summary read from the persisted forecast_results
    table (latest generation per machine) — no model retraining, always fresh.
    """
    today = date.today()
    machines = (
        db.query(Machine)
        .filter(Machine.is_active == True)
        .order_by(Machine.id.asc())
        .all()
    )

    # run_forecast deletes future rows before writing a fresh generation, so the
    # 3 nearest future months always belong to the latest persisted run.
    items = []
    for m in machines:
        rows = (
            db.query(ForecastResult)
            .filter(ForecastResult.machine_id == m.id, ForecastResult.forecast_month >= today)
            .order_by(ForecastResult.forecast_month.asc())
            .limit(3)
            .all()
        )
        if not rows:
            continue  # no persisted forecast yet — computed on demand via /forecast/{id}

        months = [
            ForecastPoint(
                month=row.forecast_month.strftime("%b-%y"),
                predicted_qty=row.predicted_qty,
                lower_bound=row.lower_bound,
                upper_bound=row.upper_bound,
            )
            for row in rows
        ]
        forecast_total = sum(r.predicted_qty for r in rows)
        confidence_pct = round(sum(r.confidence_pct for r in rows) / len(rows), 1)

        # Actual order volume over the last 90 days → avg monthly actual for trend comparison
        cutoff = today - timedelta(days=90)
        actual_qty = (
            db.query(func.sum(Order.quantity))
            .filter(Order.machine_id == m.id, Order.order_date >= cutoff)
            .scalar()
            or 0
        )
        last_actual_monthly_avg = round(actual_qty / 3.0, 1) if actual_qty else None
        monthly_forecast = forecast_total / 3.0
        trend_pct = None
        if last_actual_monthly_avg and last_actual_monthly_avg > 0:
            trend_pct = round(((monthly_forecast / last_actual_monthly_avg) - 1) * 100, 1)

        items.append(
            ForecastSummaryItem(
                machine_id=m.id,
                model_code=m.model_code,
                machine_name=m.name,
                category=m.category.name if m.category else None,
                unit_price=m.unit_price,
                color=m.color_hex,
                months=months,
                forecast_total=forecast_total,
                confidence_pct=confidence_pct,
                model_used=rows[0].model_used,
                last_actual_monthly_avg=last_actual_monthly_avg,
                trend_pct=trend_pct,
                generated_at=rows[0].generated_at,
            )
        )

    return items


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
