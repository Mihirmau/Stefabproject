from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Index
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base
from app.models.base import TimestampMixin


class AuditLog(Base, TimestampMixin):
    """
    Tracks critical system actions performed by users for governance and traceability.
    """
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(100), nullable=False, index=True)  # e.g., IMPORT_ORDERS, RETRAIN_MODELS, UPDATE_INVENTORY
    resource = Column(String(150), nullable=False)
    ip_address = Column(String(50), nullable=True)
    details = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")


class ErrorLog(Base, TimestampMixin):
    """
    Structured server error log table for production error tracking & Admin monitoring.
    """
    __tablename__ = "error_logs"

    id = Column(Integer, primary_key=True, index=True)
    level = Column(String(20), default="ERROR", nullable=False, index=True)  # ERROR, CRITICAL, WARNING
    message = Column(Text, nullable=False)
    stack_trace = Column(Text, nullable=True)
    endpoint = Column(String(200), nullable=True, index=True)
    client_ip = Column(String(50), nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)


class DataImport(Base, TimestampMixin):
    """
    Tracks CSV/Excel data import operations with validation status and error logs.
    """
    __tablename__ = "data_imports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    import_type = Column(String(50), nullable=False)  # 'orders' or 'inventory'
    filename = Column(String(255), nullable=False)
    status = Column(String(50), default="pending", nullable=False)  # pending, processing, success, failed
    rows_imported = Column(Integer, default=0, nullable=False)
    rows_rejected = Column(Integer, default=0, nullable=False)
    error_details = Column(Text, nullable=True)  # JSON or text summary of rejected row reasons
    imported_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")
