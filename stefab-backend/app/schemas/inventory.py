from typing import Optional, List
from datetime import date
from pydantic import BaseModel


class InventoryLevelResponse(BaseModel):
    id: int
    machine_id: int
    machine_code: str
    machine_name: str
    current_stock: int
    in_production: int
    safety_stock: int
    forecast_demand_q3: int
    lead_time_days: int
    coverage_pct: float
    status: str  # Healthy, Low, Critical
    as_of_date: date

    class Config:
        from_attributes = True


class InventoryUpdate(BaseModel):
    current_stock: Optional[int] = None
    in_production: Optional[int] = None
    safety_stock: Optional[int] = None


class ComponentResponse(BaseModel):
    id: int
    name: str
    unit: str
    supplier: str
    unit_cost: float
    lead_time_days: int
    current_stock: int
    avg_daily_usage: float
    days_of_supply: float
    reorder_needed: bool
    status: str  # Normal, Reorder Soon, Critical Shortage

    class Config:
        from_attributes = True


class ProductionRecommendation(BaseModel):
    machine_id: int
    machine_code: str
    machine_name: str
    category: str
    current_stock: int
    in_production: int
    safety_stock: int
    forecast_demand: int
    recommended_production: int
    coverage_pct: float
    action: str  # "Increase Production", "Maintain", "Reduce Production"
    priority: str  # "Critical", "High", "Medium", "Low"
    confidence_pct: float
    reason: str
    required_components: List[str]
    lead_time_days: int
