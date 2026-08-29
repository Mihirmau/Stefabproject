from sqlalchemy import Column, Integer, Float, Date, String, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import relationship
from app.database import Base
from app.models.base import TimestampMixin


class InventoryLevel(Base, TimestampMixin):
    """
    Inventory snapshot for finished machine units (stock, wip, safety stock).
    """
    __tablename__ = "inventory_levels"

    id = Column(Integer, primary_key=True, index=True)
    machine_id = Column(Integer, ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    current_stock = Column(Integer, default=0, nullable=False)
    in_production = Column(Integer, default=0, nullable=False)
    safety_stock = Column(Integer, default=5, nullable=False)
    as_of_date = Column(Date, nullable=False, index=True)

    # Relationships
    machine = relationship("Machine", back_populates="inventory_levels")

    # Composite index for fetching latest inventory snapshot per machine
    __table_args__ = (
        Index("idx_inventory_machine_date", "machine_id", "as_of_date"),
    )


class Component(Base, TimestampMixin):
    """
    Raw material / component item required for building machines (e.g. Electric Motors, Steel Sheets).
    """
    __tablename__ = "components"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False, index=True)
    unit = Column(String(20), default="units", nullable=False)
    supplier = Column(String(150), nullable=False)
    unit_cost = Column(Float, nullable=False)
    lead_time_days = Column(Integer, default=14, nullable=False)
    avg_daily_usage = Column(Float, default=1.0, nullable=False)

    # Relationships
    bom_items = relationship("BOMItem", back_populates="component")
    stock_levels = relationship("ComponentStock", back_populates="component")


class BOMItem(Base, TimestampMixin):
    """
    Bill of Materials: links machines to components with required quantity per finished unit.
    """
    __tablename__ = "bom_items"

    id = Column(Integer, primary_key=True, index=True)
    machine_id = Column(Integer, ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    component_id = Column(Integer, ForeignKey("components.id", ondelete="CASCADE"), nullable=False, index=True)
    qty_per_unit = Column(Integer, default=1, nullable=False)

    # Relationships
    machine = relationship("Machine", back_populates="bom_items")
    component = relationship("Component", back_populates="bom_items")

    __table_args__ = (
        UniqueConstraint("machine_id", "component_id", name="uq_bom_machine_component"),
    )


class ComponentStock(Base, TimestampMixin):
    """
    Current stock level for a component.
    """
    __tablename__ = "component_stock"

    id = Column(Integer, primary_key=True, index=True)
    component_id = Column(Integer, ForeignKey("components.id", ondelete="CASCADE"), nullable=False, index=True)
    current_stock = Column(Integer, default=0, nullable=False)
    as_of_date = Column(Date, nullable=False, index=True)

    # Relationships
    component = relationship("Component", back_populates="stock_levels")

    __table_args__ = (
        Index("idx_component_stock_date", "component_id", "as_of_date"),
    )
