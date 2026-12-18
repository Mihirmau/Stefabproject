from datetime import date, datetime
import hashlib
import json
import uuid
from typing import Dict, List, Optional, Tuple

import pandas as pd
from loguru import logger
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.database import advisory_lock, forecast_lock_key
from app.ml.chronos_model import QUANTILE_LEVELS, train_and_forecast_chronos
from app.ml.prophet_model import train_and_forecast_prophet
from app.models.forecast import ForecastResult
from app.models.machine import Machine
from app.models.order import Order
from app.models.system import ForecastJob, ForecastRun
from app.schemas.forecast import (
    ForecastPoint,
    ForecastResponse,
    ModelComparisonItem,
)
from app.services.cache_service import build_cache_key, get_cache, set_cache
from app.services.data_version import get_data_version
from app.utils.time import utcnow


FORECAST_DEDUPE_STATUSES = ("queued", "running", "success")

# Horizon used by the API and the background recompute job.
DEFAULT_FORECAST_MONTHS = 5

# Bumped whenever the selection rule or engine set changes: it is part of the
# configuration hash, so old caches, saved rows and dedupe keys stop matching.
FORECAST_ENGINE_VERSION = "prophet_chronos_v1"

# Prophet forecasts scoring worse than this are re-evaluated with Chronos.
PROPHET_MAPE_ACCEPTANCE = 15.0


class ForecastInProgressError(RuntimeError):
    """Raised when another worker holds the forecast lock and no result exists."""


def forecast_config_hash(forecast_months: int = DEFAULT_FORECAST_MONTHS) -> str:
    """Stable hash for the forecast configuration that determines results.

    The configured Chronos checkpoint is part of the hash, so switching from
    ``amazon/chronos-bolt-tiny`` to ``amazon/chronos-2`` invalidates cached
    results, saved forecasts and job deduplication even when the orders did not
    change.
    """
    payload = {
        "engine": FORECAST_ENGINE_VERSION,
        "forecast_months": int(forecast_months),
        "selection": "prophet_first_chronos_when_weak",
        "chronos_model_id": settings.CHRONOS_MODEL_ID,
        "chronos_quantiles": list(QUANTILE_LEVELS),
    }
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()[:16]


def get_monthly_orders_for_machine(machine_id: int, db: Session) -> List[Dict]:
    """
    Aggregate historical orders by month for a given machine model.
    Returns: [{'ds': '2024-08-01', 'y': 18}, ...]
    """
    # Group by year and month
    results = (
        db.query(
            func.date_trunc('month', Order.order_date).label('month_dt'),
            func.sum(Order.quantity).label('total_qty')
        )
        .filter(Order.machine_id == machine_id)
        .group_by('month_dt')
        .order_by('month_dt')
        .all()
    )

    data_points = []
    for row in results:
        month_str = row.month_dt.strftime("%Y-%m-%d") if hasattr(row.month_dt, 'strftime') else str(row.month_dt)[:10]
        data_points.append({
            "ds": month_str,
            "y": int(row.total_qty or 0)
        })

    # If database is fresh or orders are sparse, generate baseline points from
    # machine parameters. These points are flagged as synthetic so they can be
    # kept out of any reported real-world performance metric.
    if len(data_points) < 4:
        machine = db.query(Machine).filter(Machine.id == machine_id).first()
        base_qty = 15
        if machine and "AXS15" in machine.model_code:
            base_qty = 18
        elif machine and "AXE20" in machine.model_code:
            base_qty = 14
        elif machine and "D50" in machine.model_code:
            base_qty = 22
        elif machine and "TW300" in machine.model_code:
            base_qty = 3

        # Generate 12 baseline months for initial training
        cur_dt = datetime.now()
        data_points = []
        for i in range(12, 0, -1):
            dt = cur_dt - pd.DateOffset(months=i)
            # Add slight seasonal variance
            qty = max(1, int(round(base_qty * (1 + 0.02 * (12 - i)) * (0.9 + 0.2 * ((i % 3) / 3)))))
            data_points.append({
                "ds": dt.strftime("%Y-%m-01"),
                "y": qty,
                "synthetic": True,
            })

    return data_points


def history_is_synthetic(historical: List[Dict]) -> bool:
    """True when the history was generated because real orders were sparse."""
    return bool(historical) and all(bool(pt.get("synthetic")) for pt in historical)


def _historical_for_chart(historical: List[Dict]) -> List[Dict]:
    hist_12 = []
    for pt in historical[-12:]:
        dt_val = pd.to_datetime(pt["ds"])
        hist_12.append({
            "month": dt_val.strftime("%b-%y"),
            "quantity": pt["y"]
        })
    return hist_12


def _forecast_cache_key(
    data_version: int,
    machine_id: int,
    forecast_months: int,
    config_hash: Optional[str] = None,
) -> str:
    """Cache key: data version plus the full forecast configuration."""
    cfg = config_hash or forecast_config_hash(forecast_months)
    return build_cache_key(
        data_version,
        "forecast",
        "machine",
        machine_id,
        f"months:{forecast_months}",
        f"cfg:{cfg}",
    )


def _load_persisted_forecast(
    db: Session,
    machine: Machine,
    forecast_months: int,
    data_version: int,
    config_hash: Optional[str] = None,
) -> Optional[ForecastResponse]:
    """Read a persisted forecast only when data version *and* config match.

    Legacy rows written before the configuration hash existed keep a NULL
    ``config_hash``: they are preserved in the table but never reused as current.
    """
    rows = (
        db.query(ForecastResult)
        .filter(
            ForecastResult.machine_id == machine.id,
            ForecastResult.forecast_month >= date.today(),
            ForecastResult.data_version == data_version,
            ForecastResult.config_hash == config_hash,
        )
        .order_by(ForecastResult.forecast_month.asc())
        .limit(forecast_months)
        .all()
    )
    if not rows:
        return None

    historical = get_monthly_orders_for_machine(machine.id, db)
    return ForecastResponse(
        machine_id=machine.id,
        machine_code=machine.model_code,
        machine_name=machine.name,
        model_used=rows[0].model_used,
        mape_score=rows[0].mape_score,
        confidence_pct=rows[0].confidence_pct,
        generated_at=rows[0].generated_at,
        points=[
            ForecastPoint(
                month=row.forecast_month.strftime("%b-%y"),
                predicted_qty=row.predicted_qty,
                lower_bound=row.lower_bound,
                upper_bound=row.upper_bound,
            )
            for row in rows
        ],
        historical_last_12=_historical_for_chart(historical),
    )


def _compute_forecast_points(
    historical: List[Dict],
    forecast_months: int,
) -> Tuple[List[Dict], float, float, str]:
    """Select the best available forecast engine for the given history.

    Prophet stays the primary model. The configured Chronos checkpoint is only
    evaluated when Prophet fell back to the statistical baseline or scored above
    ``PROPHET_MAPE_ACCEPTANCE`` on its held-out months. A tie keeps Prophet, and
    a Chronos failure keeps the valid Prophet result (or its baseline).
    """
    # 1. Prophet first (or its transparent baseline fallback)
    p_points, p_mape, p_conf, p_model = train_and_forecast_prophet(
        historical, forecast_months
    )

    selected_points = p_points
    selected_mape = p_mape
    selected_conf = p_conf
    model_name = p_model

    # 2. Evaluate the configured Chronos checkpoint when Prophet is weak.
    if p_model != "Prophet":
        reason = f"Prophet unavailable (using {p_model})"
    elif p_mape > PROPHET_MAPE_ACCEPTANCE:
        reason = f"Prophet validation MAPE {p_mape}% > {PROPHET_MAPE_ACCEPTANCE}%"
    else:
        reason = ""

    if reason:
        chronos_model_id = settings.CHRONOS_MODEL_ID
        logger.info(f"Evaluating {chronos_model_id} because {reason}.")
        try:
            c_points, c_mape, c_conf, c_model = train_and_forecast_chronos(
                historical, forecast_months, model_id=chronos_model_id
            )
            prophet_is_real = model_name != "Statistical Baseline"
            # Prophet wins ties: Chronos must be strictly better.
            if not prophet_is_real or c_mape < selected_mape:
                selected_points = c_points
                selected_mape = c_mape
                selected_conf = c_conf
                model_name = c_model
                logger.info(
                    f"Selected {c_model} (MAPE {c_mape}%) over {p_model} "
                    f"(MAPE {p_mape}%) because {reason}."
                )
            else:
                logger.info(
                    f"Kept {model_name} (MAPE {p_mape}%) over {c_model} "
                    f"(MAPE {c_mape}%): Prophet wins ties."
                )
        except Exception as exc:
            logger.warning(
                f"Chronos evaluation failed, keeping {model_name} "
                f"(MAPE {p_mape}%): {type(exc).__name__}: {exc}"
            )

    # 3. If we only have very sparse history, label the baseline clearly.
    if len(historical) < 4 and model_name == "Statistical Baseline":
        model_name = "Statistical Baseline (Limited History)"

    return selected_points, selected_mape, selected_conf, model_name


def _persist_forecast(
    db: Session,
    machine_id: int,
    points: List[Dict],
    model_name: str,
    mape_score: float,
    confidence_pct: float,
    data_version: int,
    run_id: Optional[int],
    config_hash: Optional[str] = None,
    is_demo_history: bool = False,
) -> None:
    cur_date = date.today()
    db.query(ForecastResult).filter(
        ForecastResult.machine_id == machine_id,
        ForecastResult.forecast_month >= cur_date,
    ).delete(synchronize_session=False)

    generated_at = utcnow()
    for i, pt in enumerate(points):
        future_month_date = cur_date + pd.DateOffset(months=i + 1)
        db.add(
            ForecastResult(
                machine_id=machine_id,
                forecast_month=future_month_date.date(),
                predicted_qty=pt["predicted_qty"],
                lower_bound=pt["lower_bound"],
                upper_bound=pt["upper_bound"],
                model_used=model_name,
                mape_score=mape_score,
                confidence_pct=confidence_pct,
                generated_at=generated_at,
                data_version=data_version,
                config_hash=config_hash,
                is_demo_history=is_demo_history,
                run_id=run_id,
            )
        )


def run_forecast_for_machine(
    machine_id: int,
    db: Session,
    forecast_months: int = DEFAULT_FORECAST_MONTHS,
    force_retrain: bool = False,
    run_id: Optional[int] = None,
) -> ForecastResponse:
    """
    Run demand forecasting for a machine with versioned caching, an advisory
    lock against duplicate work across workers, and database persistence.
    """
    machine = db.query(Machine).filter(Machine.id == machine_id).first()
    if not machine:
        raise ValueError(f"Machine with id {machine_id} not found")

    data_version = get_data_version(db)
    config_hash = forecast_config_hash(forecast_months)
    cache_key = _forecast_cache_key(
        data_version, machine_id, forecast_months, config_hash
    )

    # Fast path: versioned cache.
    if not force_retrain:
        cached = get_cache(cache_key)
        if cached:
            return ForecastResponse(**cached)
        persisted = _load_persisted_forecast(
            db, machine, forecast_months, data_version, config_hash
        )
        if persisted:
            set_cache(cache_key, persisted.model_dump())
            return persisted

    with advisory_lock(
        forecast_lock_key(machine_id), settings.FORECAST_LOCK_TIMEOUT_SECONDS
    ) as acquired:
        if not acquired:
            persisted = _load_persisted_forecast(
                db, machine, forecast_months, data_version, config_hash
            )
            if persisted:
                return persisted
            raise ForecastInProgressError(
                f"Forecast for machine {machine_id} is already being computed by another worker."
            )

        # Re-check after acquiring the lock: another worker may have finished
        # while we waited, and an import may have bumped the data version.
        data_version = get_data_version(db)
        config_hash = forecast_config_hash(forecast_months)
        cache_key = _forecast_cache_key(
            data_version, machine_id, forecast_months, config_hash
        )
        if not force_retrain:
            cached = get_cache(cache_key)
            if cached:
                return ForecastResponse(**cached)
            persisted = _load_persisted_forecast(
                db, machine, forecast_months, data_version, config_hash
            )
            if persisted:
                set_cache(cache_key, persisted.model_dump())
                return persisted

        historical = get_monthly_orders_for_machine(machine_id, db)
        selected_points, selected_mape, selected_conf, model_name = _compute_forecast_points(
            historical, forecast_months
        )
        generated_at = utcnow()

        _persist_forecast(
            db=db,
            machine_id=machine_id,
            points=selected_points,
            model_name=model_name,
            mape_score=selected_mape,
            confidence_pct=selected_conf,
            data_version=data_version,
            run_id=run_id,
            config_hash=config_hash,
            is_demo_history=history_is_synthetic(historical),
        )
        db.commit()

        response = ForecastResponse(
            machine_id=machine.id,
            machine_code=machine.model_code,
            machine_name=machine.name,
            model_used=model_name,
            mape_score=selected_mape,
            confidence_pct=selected_conf,
            generated_at=generated_at,
            points=[ForecastPoint(**p) for p in selected_points],
            historical_last_12=_historical_for_chart(historical),
        )

        set_cache(cache_key, response.model_dump())
        return response


def _mirror_job_to_runs(db: Session, job: ForecastJob) -> ForecastRun:
    run = db.get(ForecastRun, job.id)
    if run is None:
        run = ForecastRun(
            id=job.id,
            task_id=job.task_id,
            status=job.status,
            trigger_source=job.trigger_source,
            data_version=job.data_version,
            config_hash=job.config_hash,
            machines_total=job.machines_total,
            machines_completed=job.machines_completed,
            machines_failed=job.machines_failed,
            error_details=job.error_details,
            started_at=job.started_at,
            finished_at=job.finished_at,
            requested_by_user_id=job.requested_by_user_id,
        )
        db.add(run)
    else:
        run.task_id = job.task_id
        run.status = job.status
        run.trigger_source = job.trigger_source
        run.data_version = job.data_version
        run.config_hash = job.config_hash
        run.machines_total = job.machines_total
        run.machines_completed = job.machines_completed
        run.machines_failed = job.machines_failed
        run.error_details = job.error_details
        run.started_at = job.started_at
        run.finished_at = job.finished_at
        run.requested_by_user_id = job.requested_by_user_id
    db.flush()
    return run


def _find_deduped_job(db: Session, data_version: int, config_hash: str) -> Optional[ForecastJob]:
    return (
        db.query(ForecastJob)
        .filter(
            ForecastJob.data_version == data_version,
            ForecastJob.config_hash == config_hash,
            ForecastJob.status.in_(FORECAST_DEDUPE_STATUSES),
        )
        .order_by(ForecastJob.id.desc())
        .first()
    )


def create_forecast_run(
    db: Session,
    trigger_source: str,
    user_id: Optional[int] = None,
    forecast_months: int = 5,
) -> Tuple[ForecastRun, bool]:
    """Stage a queued forecast job or return a deduped existing one.

    Returns ``(run, deduplicated)``. ``run`` is the FK-compatible
    ``forecast_runs`` row (mirrored from the canonical ``forecast_jobs`` row).
    """
    data_version = get_data_version(db)
    cfg_hash = forecast_config_hash(forecast_months)

    existing = _find_deduped_job(db, data_version, cfg_hash)
    if existing is not None:
        run = _mirror_job_to_runs(db, existing)
        logger.info(
            f"Forecast dedupe hit: job {existing.id} ({existing.status}) for "
            f"data_version={data_version} config_hash={cfg_hash}"
        )
        return run, True

    job = ForecastJob(
        task_id=str(uuid.uuid4()),
        status="queued",
        trigger_source=trigger_source,
        data_version=data_version,
        config_hash=cfg_hash,
        requested_by_user_id=user_id,
    )
    db.add(job)
    db.flush()
    run = _mirror_job_to_runs(db, job)
    return run, False


def execute_forecast_run(run_id: int, db_factory) -> None:
    """Background worker: recompute every active machine's forecast.

    Only one execution can move a run/job out of ``queued``; duplicate task
    scheduling and deduped repeats are harmless. Per-machine advisory locks
    serialise computation across workers. Failed machines are skipped and
    previously persisted forecasts are preserved for them.
    """
    db = db_factory()
    try:
        claimed = (
            db.query(ForecastJob)
            .filter(ForecastJob.id == run_id, ForecastJob.status == "queued")
            .update(
                {"status": "running", "started_at": utcnow()},
                synchronize_session=False,
            )
        )
        if claimed:
            db.query(ForecastRun).filter(ForecastRun.id == run_id).update(
                {"status": "running", "started_at": utcnow()},
                synchronize_session=False,
            )
        db.commit()
        if not claimed:
            return

        job = db.get(ForecastJob, run_id)
        if job is None:
            return

        machines = db.query(Machine).filter(Machine.is_active == True).all()
        job.machines_total = len(machines)
        job.data_version = get_data_version(db)
        run = db.get(ForecastRun, run_id)
        if run is not None:
            run.machines_total = job.machines_total
            run.data_version = job.data_version
        db.commit()

        errors: List[str] = []
        completed = 0
        failed = 0

        for machine in machines:
            try:
                run_forecast_for_machine(
                    machine.id,
                    db,
                    forecast_months=5,
                    force_retrain=True,
                    run_id=run_id,
                )
                completed += 1
            except Exception as exc:  # keep remaining machines and previous results
                db.rollback()
                failed += 1
                message = f"{machine.model_code}: {type(exc).__name__}: {exc}"
                errors.append(message)
                logger.error(f"Forecast job {run_id} failed for {message}")

            job = db.get(ForecastJob, run_id)
            run = db.get(ForecastRun, run_id)
            if job is None:
                return
            job.machines_completed = completed
            job.machines_failed = failed
            job.error_details = "\n".join(errors[-20:]) if errors else None
            if run is not None:
                run.machines_completed = completed
                run.machines_failed = failed
                run.error_details = job.error_details
            db.commit()

        job = db.get(ForecastJob, run_id)
        run = db.get(ForecastRun, run_id)
        if job is None:
            return
        finished_at = utcnow()
        if failed == 0:
            final_status = "success"
        elif completed > 0:
            final_status = "partial"
        else:
            final_status = "failed"
        job.machines_completed = completed
        job.machines_failed = failed
        job.finished_at = finished_at
        job.status = final_status
        if run is not None:
            run.machines_completed = completed
            run.machines_failed = failed
            run.finished_at = finished_at
            run.status = final_status
        db.commit()
        logger.info(
            f"Forecast job {run_id} {final_status}: {completed} completed, {failed} failed."
        )
    except Exception as exc:
        logger.exception(f"Forecast job {run_id} crashed: {exc}")
        try:
            db.rollback()
            finished_at = utcnow()
            err = f"{type(exc).__name__}: {exc}"
            job = db.get(ForecastJob, run_id)
            run = db.get(ForecastRun, run_id)
            if job is not None:
                job.status = "failed"
                job.finished_at = finished_at
                job.error_details = err
            if run is not None:
                run.status = "failed"
                run.finished_at = finished_at
                run.error_details = err
            if job is not None or run is not None:
                db.commit()
        except Exception:
            db.rollback()
    finally:
        db.close()


def get_all_model_comparisons(db: Session) -> List[ModelComparisonItem]:
    """Model comparison computed from the forecasts that actually ran.

    Every number here is aggregated from ``forecast_results`` for the next
    future months: MAPE and confidence come from the persisted rows, so the page
    cannot show a benchmark that no run produced. Rows that were trained on
    generated demo history are excluded, so a synthetic series is never reported
    as real-world performance.
    """
    rows = (
        db.query(
            ForecastResult.model_used,
            func.avg(ForecastResult.mape_score),
            func.avg(ForecastResult.confidence_pct),
            func.count(func.distinct(ForecastResult.machine_id)),
            func.count(ForecastResult.id),
        )
        .filter(
            ForecastResult.forecast_month >= date.today(),
            ForecastResult.is_demo_history.is_(False),
        )
        .group_by(ForecastResult.model_used)
        .all()
    )
    if not rows:
        return []

    best_mape = min(float(r[1] or 0.0) for r in rows)
    items: List[ModelComparisonItem] = []
    for model_used, avg_mape, avg_conf, machines, points in rows:
        mape = round(float(avg_mape or 0.0), 2)
        is_baseline = "Baseline" in (model_used or "")
        items.append(
            ModelComparisonItem(
                model_name=model_used,
                model_type="Statistical baseline" if is_baseline else "Trained time-series model",
                mape=mape,
                confidence_score=round(float(avg_conf or 0.0), 1),
                status="Selected" if mape == best_mape else "Runner-up",
                strengths=f"Persisted for {machines} machine(s), {points} forecast month(s)",
                selected_for="Lowest measured MAPE across the current forecast set",
            )
        )
    return sorted(items, key=lambda i: i.mape)
