from sqlalchemy import Column, Integer, Float, Date, DateTime, String, ForeignKey, Index
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base
from app.models.base import TimestampMixin


class ForecastResult(Base, TimestampMixin):
    """
    Persisted machine learning forecast outputs per machine and future month.
    """
    __tablename__ = "forecast_results"

    id = Column(Integer, primary_key=True, index=True)
    machine_id = Column(Integer, ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    forecast_month = Column(Date, nullable=False, index=True)
    predicted_qty = Column(Integer, nullable=False)
    lower_bound = Column(Integer, nullable=False)
    upper_bound = Column(Integer, nullable=False)
    model_used = Column(String(50), default="Prophet", nullable=False)  # Prophet, Random Forest, ARIMA, etc.
    mape_score = Column(Float, nullable=False)  # Mean Absolute Percentage Error
    confidence_pct = Column(Float, nullable=False, default=94.2)
    generated_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    machine = relationship("Machine", back_populates="forecast_results")

    # Composite index for querying the latest forecast series for a machine
    __table_args__ = (
        Index("idx_forecast_machine_month", "machine_id", "forecast_month"),
    )
