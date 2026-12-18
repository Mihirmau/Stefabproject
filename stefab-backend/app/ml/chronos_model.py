"""Amazon Chronos adapter for the secondary demand-forecasting path.

Prophet remains the primary model; Chronos is only evaluated when Prophet is
unavailable or its held-out MAPE is above the acceptance threshold. Nothing in
this module imports torch or contacts the Hugging Face Hub at import time, so
login, application startup, ``/health`` and ``/ready`` never download weights.
The configured checkpoint is loaded on first real use and then reused.
"""

from __future__ import annotations

import threading
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
import pandas as pd
from loguru import logger

from app.config import CHRONOS_ALLOWED_MODEL_IDS, settings

# Interval levels persisted into lower_bound / predicted_qty / upper_bound.
LOWER_QUANTILE = 0.1
MEDIAN_QUANTILE = 0.5
UPPER_QUANTILE = 0.9
QUANTILE_LEVELS: Tuple[float, ...] = (LOWER_QUANTILE, MEDIAN_QUANTILE, UPPER_QUANTILE)

MIN_HISTORY_POINTS = 4

_pipeline_lock = threading.Lock()
_pipeline: Any = None
_pipeline_model_id: Optional[str] = None


class ChronosUnavailableError(RuntimeError):
    """Raised when the configured Chronos checkpoint cannot be loaded or run."""


def resolve_model_id(model_id: Optional[str] = None) -> str:
    """Return a validated checkpoint id (explicit arg wins over settings)."""
    value = str(model_id or settings.CHRONOS_MODEL_ID or "").strip()
    if value not in CHRONOS_ALLOWED_MODEL_IDS:
        raise ChronosUnavailableError(
            f"Unsupported Chronos checkpoint {value!r}; expected one of "
            f"{', '.join(CHRONOS_ALLOWED_MODEL_IDS)}"
        )
    return value


def model_label(model_id: str) -> str:
    """Human-readable label persisted in ``forecast_results.model_used``."""
    return f"Chronos ({model_id.split('/')[-1]})"


def load_pipeline(model_id: Optional[str] = None) -> Any:
    """Load the selected checkpoint on CPU, once per process, and reuse it."""
    global _pipeline, _pipeline_model_id

    resolved = resolve_model_id(model_id)
    with _pipeline_lock:
        if _pipeline is not None and _pipeline_model_id == resolved:
            return _pipeline

        # A different checkpoint must never be served from the previous one.
        _pipeline = None
        _pipeline_model_id = None
        try:
            from chronos import BaseChronosPipeline

            logger.info(f"Loading Chronos checkpoint {resolved} on CPU (first use only).")
            pipeline = BaseChronosPipeline.from_pretrained(
                resolved,
                device_map="cpu",
                torch_dtype="float32",
            )
        except Exception as exc:  # missing package, offline host, bad weights...
            raise ChronosUnavailableError(
                f"Chronos checkpoint {resolved} could not be loaded: "
                f"{type(exc).__name__}: {exc}"
            ) from exc

        _pipeline = pipeline
        _pipeline_model_id = resolved
        return _pipeline


def is_pipeline_loaded(model_id: Optional[str] = None) -> bool:
    """True when a checkpoint is already in memory (never triggers a load)."""
    if _pipeline is None:
        return False
    if model_id is None:
        return True
    return _pipeline_model_id == model_id


def reset_pipeline_cache() -> None:
    """Drop the cached checkpoint (tests and configuration switches)."""
    global _pipeline, _pipeline_model_id
    with _pipeline_lock:
        _pipeline = None
        _pipeline_model_id = None


def monthly_frame(historical_points: Sequence[Dict]) -> pd.DataFrame:
    """Normalise ``[{'ds': ..., 'y': ...}]`` into a sorted monthly frame."""
    if not historical_points:
        raise ChronosUnavailableError("No monthly history available for Chronos")
    df = pd.DataFrame(list(historical_points))
    if "ds" not in df.columns or "y" not in df.columns:
        raise ChronosUnavailableError("Chronos history needs 'ds' and 'y' fields")
    df["ds"] = pd.to_datetime(df["ds"], errors="coerce")
    df["y"] = pd.to_numeric(df["y"], errors="coerce").fillna(0.0)
    if df["ds"].isna().any():
        raise ChronosUnavailableError("Chronos history contains an unparseable month")
    df = df.sort_values("ds").drop_duplicates("ds", keep="last").reset_index(drop=True)
    return df


def find_monthly_gap(df: pd.DataFrame) -> Optional[str]:
    """Describe the first missing month, or ``None`` when history is contiguous.

    A gap makes the held-out comparison meaningless: the model would be asked
    for the next month while it is scored against a later month's actual orders.
    """
    # Month ordinals (year * 12 + month) compare as plain integers on every
    # supported pandas version, unlike Period/DateOffset arithmetic.
    months = (df["ds"].dt.year.astype(int) * 12 + df["ds"].dt.month.astype(int)).tolist()
    labels = df["ds"].dt.strftime("%Y-%m").tolist()
    for index in range(1, len(months)):
        step = months[index] - months[index - 1]
        if step == 0:
            return f"duplicate month {labels[index]}"
        if step != 1:
            return f"{labels[index - 1]} -> {labels[index]}"
    return None


def _to_numpy_quantiles(raw: Any, horizon: int) -> np.ndarray:
    """Return quantiles shaped ``(horizon, len(QUANTILE_LEVELS))``.

    Chronos-Bolt returns a tensor, Chronos-2 returns a list of tensors (one per
    input series), so both layouts are normalised here.
    """
    if isinstance(raw, (list, tuple)):
        stacked = [
            item.detach().cpu().numpy() if hasattr(item, "detach") else np.asarray(item)
            for item in raw
        ]
        array = np.stack(stacked)
        if array.ndim > 2 and array.shape[1] == 1:
            array = np.squeeze(array, axis=1)
    elif hasattr(raw, "detach"):
        array = raw.detach().cpu().numpy()
    else:
        array = np.asarray(raw)

    array = np.asarray(array, dtype=float)
    while array.ndim > 2 and array.shape[0] == 1:
        array = array[0]

    levels = len(QUANTILE_LEVELS)
    if array.ndim == 1:
        if array.shape[0] == levels and horizon == 1:
            array = array[None, :]
        elif horizon == 1:
            array = array[:, None]
    if array.ndim != 2:
        raise ChronosUnavailableError(f"Unexpected Chronos quantile shape {array.shape}")
    if array.shape == (levels, horizon):
        array = array.T
    if array.shape != (horizon, levels):
        raise ChronosUnavailableError(
            f"Chronos returned quantile shape {array.shape}, expected {(horizon, levels)}"
        )
    return array


def predict_quantiles(pipeline: Any, values: Sequence[float], horizon: int) -> np.ndarray:
    """Forecast ``horizon`` steps from ``values`` and return quantile rows."""
    import torch

    if horizon < 1:
        raise ChronosUnavailableError("Forecast horizon must be at least 1 month")
    context = torch.tensor(np.asarray(list(values), dtype=np.float32))
    raw, _mean = pipeline.predict_quantiles(
        [context],
        prediction_length=horizon,
        quantile_levels=list(QUANTILE_LEVELS),
    )
    return _to_numpy_quantiles(raw, horizon)


def _month_label(dt: pd.Timestamp) -> str:
    return pd.Timestamp(dt).strftime("%b-%y")


def quantiles_to_points(
    quantiles: np.ndarray,
    last_month: pd.Timestamp,
    horizon: int,
) -> List[Dict]:
    """Map median/lower/upper quantiles to the existing point schema."""
    last_period = pd.Timestamp(last_month).to_period("M")
    points: List[Dict] = []
    for step in range(horizon):
        row = quantiles[step]
        predicted = max(1, int(round(float(row[1]))))
        lower = int(round(float(row[0])))
        upper = int(round(float(row[2])))
        # Keep whole units and a coherent interval even for negative quantiles.
        lower = max(0, min(lower, predicted))
        upper = max(upper, predicted)
        month_dt = (last_period + step + 1).to_timestamp()
        points.append(
            {
                "month": _month_label(month_dt),
                "predicted_qty": predicted,
                "lower_bound": lower,
                "upper_bound": upper,
            }
        )
    return points


def train_and_forecast_chronos(
    historical_points: List[Dict],
    forecast_months: int = 5,
    model_id: Optional[str] = None,
) -> Tuple[List[Dict], float, float, str]:
    """Validate the checkpoint on held-out months, then forecast the horizon.

    Returns ``(forecast_points, mape_score, confidence_pct, model_label)``.
    Raises :class:`ChronosUnavailableError` instead of silently degrading, so the
    caller can keep the valid Prophet result or the statistical baseline.
    """
    resolved = resolve_model_id(model_id)
    df = monthly_frame(historical_points)
    if len(df) < MIN_HISTORY_POINTS:
        raise ChronosUnavailableError(
            f"Chronos needs at least {MIN_HISTORY_POINTS} monthly points, got {len(df)}"
        )
    gap = find_monthly_gap(df)
    if gap:
        raise ChronosUnavailableError(
            f"Monthly history has a gap ({gap}); refusing to score across months"
        )

    # Same hold-out rule as Prophet: the most recent months are never input.
    holdout = min(3, max(1, len(df) // 5))
    train_df = df.iloc[:-holdout]
    test_df = df.iloc[-holdout:]
    if len(train_df) < 2:
        raise ChronosUnavailableError("Chronos needs at least two training months")

    pipeline = load_pipeline(resolved)

    validation = predict_quantiles(pipeline, train_df["y"].tolist(), holdout)
    predicted = validation[:, 1]
    actual = test_df["y"].to_numpy(dtype=float)
    # The horizon steps are the months right after the training window, which is
    # exactly the held-out calendar window because the series is contiguous.
    held_out_months = [
        _month_label((train_df["ds"].iloc[-1].to_period("M") + step + 1).to_timestamp())
        for step in range(holdout)
    ]
    if held_out_months != [_month_label(dt) for dt in test_df["ds"]]:
        raise ChronosUnavailableError("Held-out months do not line up with history")
    mape = float(np.mean(np.abs(actual - predicted) / np.clip(actual, 1, None)) * 100.0)

    forecast = predict_quantiles(pipeline, df["y"].tolist(), forecast_months)
    points = quantiles_to_points(forecast, df["ds"].iloc[-1], forecast_months)

    confidence_pct = max(70.0, min(98.5, round(100.0 - mape, 1)))
    logger.info(
        f"Chronos {resolved} validation MAPE {round(mape, 2)}% on "
        f"{holdout} held-out month(s); forecast horizon {forecast_months}."
    )
    return points, round(mape, 2), confidence_pct, model_label(resolved)
