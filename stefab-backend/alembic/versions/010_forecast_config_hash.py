"""Track the forecast configuration and whether demo history produced a row.

Cached results, saved forecasts and job deduplication must not survive a change
of forecasting configuration (for example switching the Chronos checkpoint),
even when the order data did not change. ``forecast_results.config_hash`` stores
the configuration that produced each row so reuse can require an exact match.

Rows written before this revision keep a NULL ``config_hash``: they stay in the
table as legacy records and are simply never treated as current output.

Revision ID: 010_forecast_config_hash
Revises: 009_forecast_jobs
Create Date: 2026-12-05
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "010_forecast_config_hash"
down_revision: Union[str, None] = "009_forecast_jobs"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "forecast_results",
        sa.Column("config_hash", sa.String(length=64), nullable=True),
    )
    op.create_index(
        "ix_forecast_results_config_hash",
        "forecast_results",
        ["config_hash"],
        unique=False,
    )
    op.add_column(
        "forecast_results",
        sa.Column(
            "is_demo_history",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )


def downgrade() -> None:
    op.drop_column("forecast_results", "is_demo_history")
    op.drop_index("ix_forecast_results_config_hash", table_name="forecast_results")
    op.drop_column("forecast_results", "config_hash")
