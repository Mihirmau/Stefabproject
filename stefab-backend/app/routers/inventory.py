from typing import List
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.inventory import InventoryLevel, Component
from app.models.machine import Machine
from app.models.user import User, UserRole
from app.schemas.inventory import (
    InventoryLevelResponse,
    InventoryUpdate,
    ComponentResponse,
    ProductionRecommendation
)
from app.services.production_service import generate_production_recommendations, get_components_status
from app.utils.auth import get_current_user, require_role

router = APIRouter(tags=["Inventory & Production Planning"])


@router.get("/inventory", response_model=List[InventoryLevelResponse])
def get_inventory_overview(db: Session = Depends(get_db)):
    """
    Returns latest inventory status and coverage percentage for all machine models.
    """
    machines = db.query(Machine).filter(Machine.is_active == True).all()
    results = []

    for m in machines:
        inv = (
            db.query(InventoryLevel)
            .filter(InventoryLevel.machine_id == m.id)
            .order_by(InventoryLevel.as_of_date.desc())
            .first()
        )
        current_stock = inv.current_stock if inv else 10
        in_prod = inv.in_production if inv else 8
        safety = inv.safety_stock if inv else 5
        as_of = inv.as_of_date if inv else date.today()

        forecast_q = 55 if "AXS" in m.model_code or "D" in m.model_code else 20
        total_avail = current_stock + in_prod
        coverage_pct = round((total_avail / max(forecast_q, 1)) * 100, 1)

        if coverage_pct < 50.0:
            inv_status = "Critical"
        elif coverage_pct < 80.0:
            inv_status = "Low"
        else:
            inv_status = "Healthy"

        results.append(
            InventoryLevelResponse(
                id=inv.id if inv else m.id,
                machine_id=m.id,
                machine_code=m.model_code,
                machine_name=m.name,
                current_stock=current_stock,
                in_production=in_prod,
                safety_stock=safety,
                forecast_demand_q3=forecast_q,
                lead_time_days=m.lead_time_days,
                coverage_pct=coverage_pct,
                status=inv_status,
                as_of_date=as_of
            )
        )

    return results


@router.put("/inventory/{machine_id}", response_model=InventoryLevelResponse)
def update_inventory_level(
    machine_id: int,
    body: InventoryUpdate,
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.PROCUREMENT, UserRole.PRODUCTION_MANAGER])),
    db: Session = Depends(get_db)
):
    """
    Update machine inventory levels (stock, in-production, safety stock).
    """
    machine = db.query(Machine).filter(Machine.id == machine_id).first()
    if not machine:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Machine not found")

    inv = (
        db.query(InventoryLevel)
        .filter(InventoryLevel.machine_id == machine_id)
        .order_by(InventoryLevel.as_of_date.desc())
        .first()
    )

    if not inv:
        inv = InventoryLevel(
            machine_id=machine_id,
            current_stock=body.current_stock or 0,
            in_production=body.in_production or 0,
            safety_stock=body.safety_stock or 5,
            as_of_date=date.today()
        )
        db.add(inv)
    else:
        if body.current_stock is not None:
            inv.current_stock = body.current_stock
        if body.in_production is not None:
            inv.in_production = body.in_production
        if body.safety_stock is not None:
            inv.safety_stock = body.safety_stock
        inv.as_of_date = date.today()

    db.commit()
    db.refresh(inv)

    forecast_q = 55 if "AXS" in machine.model_code else 25
    coverage_pct = round(((inv.current_stock + inv.in_production) / max(forecast_q, 1)) * 100, 1)

    return InventoryLevelResponse(
        id=inv.id,
        machine_id=machine.id,
        machine_code=machine.model_code,
        machine_name=machine.name,
        current_stock=inv.current_stock,
        in_production=inv.in_production,
        safety_stock=inv.safety_stock,
        forecast_demand_q3=forecast_q,
        lead_time_days=machine.lead_time_days,
        coverage_pct=coverage_pct,
        status="Healthy" if coverage_pct >= 80 else "Low" if coverage_pct >= 50 else "Critical",
        as_of_date=inv.as_of_date
    )


@router.get("/inventory/components", response_model=List[ComponentResponse])
def get_component_inventory(db: Session = Depends(get_db)):
    """
    Returns inventory levels and supplier lead-time status for all Bill-of-Materials components.
    """
    return get_components_status(db)


@router.get("/production/recommendations", response_model=List[ProductionRecommendation])
def get_production_recommendations(db: Session = Depends(get_db)):
    """
    Generate AI-driven production planning recommendations per machine model.
    """
    return generate_production_recommendations(db)
