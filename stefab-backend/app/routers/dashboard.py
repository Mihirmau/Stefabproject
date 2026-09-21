from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models.order import Order
from app.models.machine import Machine
from app.models.inventory import InventoryLevel
from app.models.audit import DataImport
from app.models.forecast import ForecastResult
from app.utils.auth import get_current_user, User
from loguru import logger
import json

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

@router.get("/summary")
def get_dashboard_summary(db: Session = Depends(get_db)):
    """
    Main dashboard endpoint gathering KPIs, historical sales, and inventory health.
    """
    logger.info("Executing REAL SQL QUERY for Dashboard endpoint against Neon PostgreSQL")
    
    # 1. Row counts debug
    orders_count = db.query(Order).count()
    machines_count = db.query(Machine).count()
    inventory_count = db.query(InventoryLevel).count()
    logger.info(f"DB Row Counts: Orders={orders_count}, Machines={machines_count}, Inventory={inventory_count}")

    # 2. Historical sales by category (live aggregation against Neon PostgreSQL)
    # Get total orders grouped by machine category
    from app.models.category import Category
    category_sales = (
        db.query(Category.name, func.sum(Order.quantity).label('total_qty'))
        .select_from(Machine)
        .join(Category, Machine.category_id == Category.id)
        .join(Order, Machine.id == Order.machine_id)
        .group_by(Category.name)
        .all()
    )

    category_data = [{"name": name, "value": int(qty or 0), "color": "#0F4C81"} for name, qty in category_sales]

    # 3. Production Health (Inventory + Machine)
    # Only the LATEST inventory snapshot per machine is used, so a fresh CSV
    # import is reflected immediately instead of showing historical snapshots.
    health_data = []
    stockout_count = 0
    overproduced_count = 0

    inv_levels = (
        db.query(InventoryLevel, Machine)
        .join(Machine, InventoryLevel.machine_id == Machine.id)
        .order_by(Machine.id, InventoryLevel.as_of_date.desc())
        .all()
    )
    seen_machines = set()
    for inv, mach in inv_levels:
        if mach.id in seen_machines:
            continue
        seen_machines.add(mach.id)
        # Simplistic forecast Q3 logic for demo
        forecast_q = 50 
        coverage = (inv.current_stock + inv.in_production) / (forecast_q or 1)
        status = "optimal"
        if coverage < 0.5:
            status = "critical"
            stockout_count += 1
        elif coverage > 1.2:
            status = "overstocked"
            overproduced_count += 1

        health_data.append({
            "machineId": mach.id,
            "machineName": mach.name,
            "machineCategory": mach.category.name if mach.category else "Machinery",
            "currentStock": inv.current_stock,
            "forecastQ": forecast_q,
            "leadTime": mach.lead_time_days,
            "inProduction": inv.in_production,
            "status": status
        })

    # 4. KPIs
    total_sales_val = db.query(func.sum(Order.quantity * Order.unit_price_at_sale)).scalar() or 0
    
    kpis = {
        "forecastedUnitsNextQuarter": {"value": 450, "change": 12, "sparkline": [10, 20, 30]},
        "stockoutRiskModels": {"value": stockout_count, "change": 2, "sparkline": [1,2,3], "models": ["AXS15"]},
        "overproducedModels": {"value": overproduced_count, "change": 1, "sparkline": [1,2,3], "models": ["D50"]},
        "estimatedCostSavings": {"value": total_sales_val * 0.1, "change": 5, "sparkline": [100000, 200000, 300000]}
    }

    # 5. Chart Data (historical orders grouped by month)
    # Simple workaround: fetch all and group in Python to avoid complex SQL date functions across DB dialects
    all_orders = db.query(Order.order_date, Order.quantity).all()
    monthly = {}
    for o in all_orders:
        month_str = o.order_date.strftime("%b-%y") if o.order_date else "Unknown"
        monthly[month_str] = monthly.get(month_str, 0) + o.quantity

    chart_data = [{"month": m, "Historical": q, "Forecast": None} for m, q in monthly.items()]

    return {
        "kpiData": kpis,
        "categoryData": category_data,
        "productionHealth": health_data,
        "chartData": chart_data[-12:], # Last 12 entries
    }


@router.get("/debug/row-counts")
def get_db_row_counts(db: Session = Depends(get_db)):
    """
    Debug endpoint: returns live row counts from every key table in Neon PostgreSQL.
    Use this to confirm data import is actually persisting to the database.
    """
    counts = {
        "orders": db.query(Order).count(),
        "machines": db.query(Machine).count(),
        "inventory_levels": db.query(InventoryLevel).count(),
        "data_imports": db.query(DataImport).count(),
    }
    logger.info(f"DEBUG row counts from Neon DB: {counts}")
    # Get last import time too
    last_import = db.query(DataImport).filter(DataImport.status.in_(["success","partial_success"])).order_by(DataImport.imported_at.desc()).first()
    last_import_at = last_import.imported_at.isoformat() if last_import else None
    last_import_file = last_import.filename if last_import else None
    return {
        "row_counts": counts,
        "last_import_at": last_import_at,
        "last_import_file": last_import_file,
    }
