"""Tests for the Chronos secondary forecasting engine.

Mocked tests never download model weights and run anywhere. Real inference tests
are marked ``real_inference`` and run one checkpoint per process, selected with
``CHRONOS_REAL_MODEL``:

    CHRONOS_REAL_MODEL=amazon/chronos-bolt-tiny pytest -m real_inference
    CHRONOS_REAL_MODEL=amazon/chronos-2 pytest -m real_inference

Database-backed tests need a disposable PostgreSQL database. They run only when
``TEST_DATABASE_URL`` matches the configured ``DATABASE_URL`` (so a developer's
normal database is never touched).
"""

import os
import subprocess
import sys
import uuid
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]

from app.config import CHRONOS_ALLOWED_MODEL_IDS, Settings  # noqa: E402
from app.ml import chronos_model  # noqa: E402
from app.schemas.forecast import ForecastResponse  # noqa: E402
from app.services import forecast_service  # noqa: E402

BOLT = "amazon/chronos-bolt-tiny"
CHRONOS2 = "amazon/chronos-2"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def monthly_history(months: int = 12, start: str = "2024-01-01", base: int = 20):
    points = []
    dt = pd.Timestamp(start)
    for index in range(months):
        month = dt + pd.DateOffset(months=index)
        points.append({"ds": month.strftime("%Y-%m-01"), "y": base + (index % 4)})
    return points


def history_with_gap(start: str = "2024-01-01", months: int = 10, skip: int = 4):
    points = monthly_history(months=months, start=start)
    return [pt for index, pt in enumerate(points) if index != skip]


def fixed_quantiles(quantiles, horizon):
    return np.tile(np.asarray(quantiles, dtype=float), (horizon, 1))


def points_payload(label_value: int = 10):
    return [
        {
            "month": "Jan-27",
            "predicted_qty": label_value,
            "lower_bound": label_value - 2,
            "upper_bound": label_value + 3,
        }
    ]


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------
def test_settings_default_and_allowed_values():
    default = Settings(_env_file=None)
    assert default.CHRONOS_MODEL_ID == BOLT
    assert CHRONOS_ALLOWED_MODEL_IDS == (BOLT, CHRONOS2)
    assert Settings(_env_file=None, CHRONOS_MODEL_ID=CHRONOS2).CHRONOS_MODEL_ID == CHRONOS2


def test_settings_rejects_unknown_checkpoint():
    with pytest.raises(Exception) as excinfo:
        Settings(_env_file=None, CHRONOS_MODEL_ID="amazon/chronos-t5-large")
    assert "CHRONOS_MODEL_ID" in str(excinfo.value)


def test_resolve_model_id_rejects_unsupported_value():
    with pytest.raises(chronos_model.ChronosUnavailableError):
        chronos_model.resolve_model_id("amazon/chronos-t5-large")


# ---------------------------------------------------------------------------
# Import safety: no weights, no torch at import time
# ---------------------------------------------------------------------------
def test_importing_forecast_path_does_not_load_weights():
    code = (
        "import sys\n"
        "import app.ml.chronos_model as m\n"
        "import app.services.forecast_service\n"
        "assert not m.is_pipeline_loaded(), 'a checkpoint was loaded at import time'\n"
        "assert 'torch' not in sys.modules, 'torch imported at import time'\n"
        "assert 'chronos' not in sys.modules, 'chronos imported at import time'\n"
        "assert 'transformers' not in sys.modules, 'transformers imported at import time'\n"
    )
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=str(BACKEND_ROOT),
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr or result.stdout


# ---------------------------------------------------------------------------
# Quantile handling
# ---------------------------------------------------------------------------
class _TensorLike:
    """Minimal torch-tensor stand-in: .detach().cpu().numpy()."""

    def __init__(self, array):
        self._array = np.asarray(array, dtype=float)

    def detach(self):
        return self

    def cpu(self):
        return self

    def numpy(self):
        return self._array


def test_normalise_quantiles_batch_quantile_horizon_layout():
    raw = np.arange(1 * 3 * 4, dtype=float).reshape(1, 3, 4)
    array = chronos_model._to_numpy_quantiles(raw, horizon=4)
    assert array.shape == (4, 3)
    assert np.allclose(array[:, 1], raw[0, 1])


def test_normalise_quantiles_chronos2_list_layout():
    raw = [_TensorLike(np.arange(3 * 6, dtype=float).reshape(1, 3, 6))]
    array = chronos_model._to_numpy_quantiles(raw, horizon=6)
    assert array.shape == (6, 3)


def test_normalise_quantiles_rejects_wrong_shape():
    with pytest.raises(chronos_model.ChronosUnavailableError):
        chronos_model._to_numpy_quantiles(np.zeros((5, 2)), horizon=5)


def test_points_are_nonnegative_whole_units_and_ordered():
    quantiles = np.array(
        [
            [-5.0, 0.2, 1.0],
            [3.4, 7.6, 6.0],  # upper below median must be lifted
        ]
    )
    points = chronos_model.quantiles_to_points(quantiles, pd.Timestamp("2026-11-01"), 2)
    assert [pt["month"] for pt in points] == ["Dec-26", "Jan-27"]
    for pt in points:
        for key in ("predicted_qty", "lower_bound", "upper_bound"):
            assert isinstance(pt[key], int)
        assert pt["lower_bound"] >= 0
        assert pt["lower_bound"] <= pt["predicted_qty"] <= pt["upper_bound"]
    assert points[0]["predicted_qty"] == 1
    assert points[1]["predicted_qty"] == 8


# ---------------------------------------------------------------------------
# Gap detection and held-out scoring
# ---------------------------------------------------------------------------
def test_find_monthly_gap_reports_missing_month():
    frame = chronos_model.monthly_frame(history_with_gap())
    gap = chronos_model.find_monthly_gap(frame)
    assert gap is not None
    assert "->" in gap


def test_contiguous_history_has_no_gap():
    frame = chronos_model.monthly_frame(monthly_history(12))
    assert chronos_model.find_monthly_gap(frame) is None


def test_chronos_refuses_to_score_across_a_gap(monkeypatch):
    monkeypatch.setattr(chronos_model, "load_pipeline", lambda model_id=None: object())
    with pytest.raises(chronos_model.ChronosUnavailableError):
        chronos_model.train_and_forecast_chronos(history_with_gap(), 5, BOLT)


def test_held_out_validation_uses_only_earlier_months(monkeypatch):
    calls = []

    def fake_predict(pipeline, values, horizon):
        calls.append({"values": list(values), "horizon": horizon})
        return fixed_quantiles([[10.0, 12.0, 15.0]], horizon)

    monkeypatch.setattr(chronos_model, "load_pipeline", lambda model_id=None: object())
    monkeypatch.setattr(chronos_model, "predict_quantiles", fake_predict)

    history = monthly_history(12)
    points, mape, confidence, label = chronos_model.train_and_forecast_chronos(history, 5, BOLT)

    assert len(calls) == 2
    # holdout = min(3, 12 // 5) = 2 -> validation context excludes the last two months
    assert calls[0]["horizon"] == 2
    assert calls[0]["values"] == [pt["y"] for pt in history[:-2]]
    assert calls[1]["horizon"] == 5
    assert calls[1]["values"] == [pt["y"] for pt in history]
    assert len(points) == 5
    assert label == "Chronos (chronos-bolt-tiny)"
    assert mape > 0
    assert 70.0 <= confidence <= 98.5


# ---------------------------------------------------------------------------
# Prophet-first selection (mocked engines)
# ---------------------------------------------------------------------------
def _prophet(points, mape, model="Prophet"):
    return points, mape, max(70.0, 100.0 - mape), model


def test_healthy_prophet_never_calls_chronos(monkeypatch):
    monkeypatch.setattr(
        forecast_service, "train_and_forecast_prophet", lambda h, m: _prophet(points_payload(9), 8.0)
    )

    def explode(*args, **kwargs):
        raise AssertionError("Chronos must not run when Prophet is accurate")

    monkeypatch.setattr(forecast_service, "train_and_forecast_chronos", explode)

    points, mape, confidence, model = forecast_service._compute_forecast_points(monthly_history(12), 5)
    assert model == "Prophet"
    assert points[0]["predicted_qty"] == 9
    assert (points, mape, confidence, model)[1] == 8.0


def test_weak_prophet_is_replaced_by_chronos(monkeypatch):
    monkeypatch.setattr(
        forecast_service, "train_and_forecast_prophet", lambda h, m: _prophet(points_payload(9), 28.0)
    )
    monkeypatch.setattr(
        forecast_service,
        "train_and_forecast_chronos",
        lambda h, m, model_id=None: (points_payload(14), 9.5, 90.5, "Chronos (chronos-2)"),
    )
    monkeypatch.setattr(forecast_service.settings, "CHRONOS_MODEL_ID", CHRONOS2)

    points, mape, confidence, model = forecast_service._compute_forecast_points(monthly_history(12), 5)
    assert model == "Chronos (chronos-2)"
    assert points[0]["predicted_qty"] == 14
    assert mape == 9.5
    assert confidence == 90.5


def test_prophet_baseline_is_replaced_by_chronos(monkeypatch):
    monkeypatch.setattr(
        forecast_service,
        "train_and_forecast_prophet",
        lambda h, m: _prophet(points_payload(6), 12.0, model="Statistical Baseline"),
    )
    monkeypatch.setattr(
        forecast_service,
        "train_and_forecast_chronos",
        lambda h, m, model_id=None: (points_payload(11), 22.0, 78.0, "Chronos (chronos-bolt-tiny)"),
    )

    _, _, _, model = forecast_service._compute_forecast_points(monthly_history(12), 5)
    # A real trained model beats the statistical baseline even with worse MAPE.
    assert model == "Chronos (chronos-bolt-tiny)"


def test_prophet_keeps_a_tie(monkeypatch):
    monkeypatch.setattr(
        forecast_service, "train_and_forecast_prophet", lambda h, m: _prophet(points_payload(9), 20.0)
    )
    monkeypatch.setattr(
        forecast_service,
        "train_and_forecast_chronos",
        lambda h, m, model_id=None: (points_payload(12), 20.0, 80.0, "Chronos (chronos-bolt-tiny)"),
    )

    points, _, _, model = forecast_service._compute_forecast_points(monthly_history(12), 5)
    assert model == "Prophet"
    assert points[0]["predicted_qty"] == 9


def test_chronos_failure_keeps_the_prophet_result(monkeypatch):
    monkeypatch.setattr(
        forecast_service, "train_and_forecast_prophet", lambda h, m: _prophet(points_payload(9), 31.0)
    )

    def boom(*args, **kwargs):
        raise chronos_model.ChronosUnavailableError("checkpoint could not be loaded")

    monkeypatch.setattr(forecast_service, "train_and_forecast_chronos", boom)

    points, mape, _, model = forecast_service._compute_forecast_points(monthly_history(12), 5)
    assert model == "Prophet"
    assert points[0]["predicted_qty"] == 9
    assert mape == 31.0


def test_checkpoint_download_failure_is_reported(monkeypatch):
    chronos = pytest.importorskip("chronos")

    def boom(model_id, *args, **kwargs):
        raise OSError("no route to huggingface.co")

    monkeypatch.setattr(chronos.BaseChronosPipeline, "from_pretrained", staticmethod(boom))
    chronos_model.reset_pipeline_cache()
    try:
        with pytest.raises(chronos_model.ChronosUnavailableError) as excinfo:
            chronos_model.load_pipeline(BOLT)
        assert "could not be loaded" in str(excinfo.value)
        assert not chronos_model.is_pipeline_loaded()
    finally:
        chronos_model.reset_pipeline_cache()


# ---------------------------------------------------------------------------
# Cache keys, saved results and job dedupe
# ---------------------------------------------------------------------------
def test_config_hash_and_cache_key_change_with_the_checkpoint(monkeypatch):
    original_hash = forecast_service.forecast_config_hash(5)
    original_key = forecast_service._forecast_cache_key(4, 2, 5, original_hash)

    monkeypatch.setattr(forecast_service.settings, "CHRONOS_MODEL_ID", CHRONOS2)
    switched_hash = forecast_service.forecast_config_hash(5)
    switched_key = forecast_service._forecast_cache_key(4, 2, 5, switched_hash)

    assert original_hash != switched_hash
    assert original_key != switched_key
    assert "amazon/chronos-2" not in switched_hash  # hashed, not embedded


def test_cached_payload_is_not_served_for_another_configuration():
    from app.services.cache_service import get_cache, invalidate_all_cache, set_cache

    invalidate_all_cache()
    key_a = forecast_service._forecast_cache_key(
        1, 99, 5, forecast_service.forecast_config_hash(5)
    )
    set_cache(key_a, {"model_used": "Chronos (chronos-bolt-tiny)"})
    assert get_cache(key_a) is not None

    # Same data version, different checkpoint -> different key, no stale hit.
    key_b = forecast_service._forecast_cache_key(1, 99, 5, "different-config-hash")
    assert get_cache(key_b) is None
    invalidate_all_cache()


def test_api_response_shape_is_unchanged():
    assert list(ForecastResponse.model_fields) == [
        "machine_id",
        "machine_code",
        "machine_name",
        "model_used",
        "mape_score",
        "confidence_pct",
        "generated_at",
        "points",
        "historical_last_12",
    ]


# ---------------------------------------------------------------------------
# Database-backed reuse tests (disposable PostgreSQL)
# ---------------------------------------------------------------------------
def _database_available() -> bool:
    test_url = os.environ.get("TEST_DATABASE_URL")
    configured = os.environ.get("DATABASE_URL")
    return bool(test_url) and test_url == configured


db_required = pytest.mark.skipif(
    not _database_available(),
    reason="needs TEST_DATABASE_URL == DATABASE_URL (disposable PostgreSQL)",
)


@pytest.fixture()
def db():
    from app.database import SessionLocal, engine

    session = SessionLocal()
    try:
        version = session.execute(
            __import__("sqlalchemy").text("SELECT version_num FROM alembic_version")
        ).scalar()
        if version != "010_forecast_config_hash":
            pytest.skip(f"disposable database is at revision {version}, expected 010_forecast_config_hash")
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def test_machine(db):
    from app.models.category import Category
    from app.models.machine import Machine

    suffix = uuid.uuid4().hex[:8]
    category = Category(name=f"Chronos test {suffix}")
    db.add(category)
    db.flush()
    machine = Machine(
        model_code=f"AXS15-C{suffix}",
        name="Chronos test machine",
        category_id=category.id,
        capacity="15 kg",
        unit_price=1000.0,
        production_cost=600.0,
        lead_time_days=21,
        color_hex="#0F4C81",
        is_active=True,
    )
    db.add(machine)
    db.commit()
    yield machine
    from app.models.forecast import ForecastResult

    db.query(ForecastResult).filter(ForecastResult.machine_id == machine.id).delete()
    db.query(Machine).filter(Machine.id == machine.id).delete()
    db.query(Category).filter(Category.id == category.id).delete()
    db.commit()


@db_required
def test_saved_forecast_is_only_reused_for_the_same_configuration(db, test_machine):
    from app.models.forecast import ForecastResult
    from app.services.data_version import get_data_version

    data_version = get_data_version(db)
    current_hash = forecast_service.forecast_config_hash(5)
    db.add_all(
        [
            ForecastResult(
                machine_id=test_machine.id,
                forecast_month=pd.Timestamp("2027-01-01").date(),
                predicted_qty=11,
                lower_bound=9,
                upper_bound=14,
                model_used="Chronos (chronos-bolt-tiny)",
                mape_score=6.0,
                confidence_pct=94.0,
                data_version=data_version,
                config_hash=current_hash,
            ),
            ForecastResult(
                machine_id=test_machine.id,
                forecast_month=pd.Timestamp("2027-02-01").date(),
                predicted_qty=12,
                lower_bound=10,
                upper_bound=15,
                model_used="Chronos (chronos-bolt-tiny)",
                mape_score=6.0,
                confidence_pct=94.0,
                data_version=data_version,
                config_hash=None,  # legacy row, unknown configuration
            ),
        ]
    )
    db.commit()

    matching = forecast_service._load_persisted_forecast(
        db, test_machine, 5, data_version, current_hash
    )
    assert matching is not None
    assert matching.model_used == "Chronos (chronos-bolt-tiny)"
    assert [p.predicted_qty for p in matching.points] == [11]  # legacy row not reused

    other_config = forecast_service._load_persisted_forecast(
        db, test_machine, 5, data_version, "another-config-hash"
    )
    assert other_config is None


@db_required
def test_run_recomputes_when_the_checkpoint_changes(db, test_machine, monkeypatch):
    from app.models.forecast import ForecastResult
    from app.services.cache_service import invalidate_all_cache

    invalidate_all_cache()
    monkeypatch.setattr(
        forecast_service,
        "_compute_forecast_points",
        lambda historical, months: (points_payload(21), 5.0, 95.0, "Chronos (chronos-bolt-tiny)"),
    )
    first = forecast_service.run_forecast_for_machine(test_machine.id, db, forecast_months=5)
    assert first.model_used == "Chronos (chronos-bolt-tiny)"

    monkeypatch.setattr(
        forecast_service,
        "_compute_forecast_points",
        lambda historical, months: (points_payload(34), 4.0, 96.0, "Chronos (chronos-2)"),
    )
    monkeypatch.setattr(forecast_service.settings, "CHRONOS_MODEL_ID", CHRONOS2)
    second = forecast_service.run_forecast_for_machine(test_machine.id, db, forecast_months=5)

    # The previous configuration's cached/persisted result must not be returned.
    assert second.model_used == "Chronos (chronos-2)"
    assert second.points[0].predicted_qty == 34

    rows = (
        db.query(ForecastResult)
        .filter(ForecastResult.machine_id == test_machine.id)
        .order_by(ForecastResult.forecast_month)
        .all()
    )
    assert {row.config_hash for row in rows} == {forecast_service.forecast_config_hash(5)}
    assert all(row.is_demo_history is True for row in rows)  # no real orders in the test DB
    invalidate_all_cache()


@db_required
def test_background_job_dedupe_is_per_configuration(db):
    from app.services.cache_service import invalidate_all_cache

    invalidate_all_cache()
    first_run, first_deduped = forecast_service.create_forecast_run(db, trigger_source="test")
    db.commit()
    assert first_deduped is False

    repeat_run, repeat_deduped = forecast_service.create_forecast_run(db, trigger_source="test")
    db.commit()
    assert repeat_deduped is True
    assert repeat_run.id == first_run.id

    original = forecast_service.settings.CHRONOS_MODEL_ID
    try:
        forecast_service.settings.CHRONOS_MODEL_ID = CHRONOS2
        other_run, other_deduped = forecast_service.create_forecast_run(db, trigger_source="test")
        db.commit()
    finally:
        forecast_service.settings.CHRONOS_MODEL_ID = original

    assert other_deduped is False
    assert other_run.config_hash != first_run.config_hash

    from app.models.system import ForecastJob, ForecastRun

    for run_id in {first_run.id, other_run.id}:
        db.query(ForecastJob).filter(ForecastJob.id == run_id).delete()
        db.query(ForecastRun).filter(ForecastRun.id == run_id).delete()
    db.commit()


# ---------------------------------------------------------------------------
# Real inference: one checkpoint per process
# ---------------------------------------------------------------------------
@pytest.mark.real_inference
@pytest.mark.parametrize("model_id", CHRONOS_ALLOWED_MODEL_IDS)
def test_real_checkpoint_forecast(model_id, monkeypatch):
    selected = os.environ.get("CHRONOS_REAL_MODEL")
    if not selected:
        pytest.skip("set CHRONOS_REAL_MODEL to run real Chronos inference")
    if selected != model_id:
        pytest.skip(f"this process only runs {selected}")

    pytest.importorskip("chronos")
    monkeypatch.setattr(chronos_model.settings, "CHRONOS_MODEL_ID", model_id)
    chronos_model.reset_pipeline_cache()

    history = monthly_history(months=18, start="2024-01-01", base=24)
    points, mape, confidence, label = chronos_model.train_and_forecast_chronos(
        history, forecast_months=5
    )

    assert label == chronos_model.model_label(model_id)
    assert len(points) == 5
    assert mape >= 0
    assert 70.0 <= confidence <= 98.5
    for index, point in enumerate(points):
        assert set(point) == {"month", "predicted_qty", "lower_bound", "upper_bound"}
        assert isinstance(point["predicted_qty"], int)
        assert point["predicted_qty"] >= 1
        assert 0 <= point["lower_bound"] <= point["predicted_qty"] <= point["upper_bound"]
        if index:
            assert point["month"] != points[index - 1]["month"]
    assert chronos_model.is_pipeline_loaded(model_id)
    chronos_model.reset_pipeline_cache()


@pytest.mark.real_inference
def test_real_prophet_still_works_alongside_chronos(monkeypatch):
    from app.ml.prophet_model import train_and_forecast_prophet

    history = monthly_history(months=18, start="2024-01-01", base=24)
    points, mape, confidence, label = train_and_forecast_prophet(history, 5)
    assert label == "Prophet"
    assert len(points) == 5
    assert all(pt["predicted_qty"] >= 1 for pt in points)
