from datetime import datetime
from sqlalchemy import Column, DateTime, func


class TimestampMixin:
    """
    Mixin providing created_at and updated_at timestamps.
    """
    created_at = Column(DateTime, default=datetime.utcnow, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, server_default=func.now(), nullable=False)
