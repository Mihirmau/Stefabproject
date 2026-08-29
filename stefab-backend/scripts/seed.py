"""
Stefab Smart Demand & Production Planning System
Database Seeding Script

Populates PostgreSQL database with initial reference entities:
- Categories
- Regions
- Customer Segments
- Machine Models
- Bill of Materials & Components
- Default Users with role permissions
- 24 Months of Historical Orders
- Current Inventory Snapshots

Usage:
    python scripts/seed.py
"""

import sys
import os
from datetime import datetime, date, timedelta

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.config import settings
from app.database import engine, Base, SessionLocal
from app.models.category import Category
from app.models.region import Region
from app.models.customer_segment import CustomerSegment
from app.models.machine import Machine
from app.models.order import Order
from app.models.inventory import InventoryLevel, Component, BOMItem, ComponentStock
from app.models.user import User, UserRole
from app.models.audit import AuditLog
from app.utils.auth import hash_password


def seed_database():
    print("=" * 60)
    print("STEFAB DATABASE INITIALIZATION & SEEDING")
    print(f"Connecting to: {settings.DATABASE_URL.split('@')[-1] if '@' in settings.DATABASE_URL else 'PostgreSQL'}")
    print("=" * 60)

    # 1. Ensure all tables exist
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 2. Seed Default Users (Admin, Production Manager, Procurement, Sales)
        users_data = [
            {
                "email": settings.SEED_ADMIN_EMAIL.lower().strip(),
                "full_name": "System Administrator",
                "password": settings.SEED_ADMIN_PASSWORD,
                "role": UserRole.ADMIN
            },
            {
                "email": "production@stefab.in",
                "full_name": "Rajesh Sharma (Plant Head)",
                "password": "Production@2026!",
                "role": UserRole.PRODUCTION_MANAGER
            },
            {
                "email": "procurement@stefab.in",
                "full_name": "Anita Verma (Supply Chain)",
                "password": "Procurement@2026!",
                "role": UserRole.PROCUREMENT
            },
            {
                "email": "sales@stefab.in",
                "full_name": "Vikram Malhotra (Regional Sales)",
                "password": "Sales@2026!",
                "role": UserRole.SALES
            }
        ]

        for u in users_data:
            existing = db.query(User).filter(User.email == u["email"]).first()
            if not existing:
                user = User(
                    email=u["email"],
                    full_name=u["full_name"],
                    hashed_password=hash_password(u["password"]),
                    role=u["role"],
                    is_active=True
                )
                db.add(user)
                print(f"  [+] Created user: {u['email']} ({u['role']})")
        db.commit()

        # 3. Seed Categories
        categories_data = [
            ("Washer Extractors", "Commercial and heavy industrial automated washer extractors"),
            ("Dryers", "High-efficiency tumbling industrial dryers"),
            ("Ironers", "Flatwork cylinder ironers for flat linen & bedsheets"),
            ("Tunnel Washers", "Continuous batch tunnel washing systems"),
            ("Dry Cleaning", "Closed-circuit eco dry cleaning systems"),
            ("Hydro Extractors", "Centrifugal water extraction systems"),
            ("Finishing", "Pneumatic pressing and garment finishing machines"),
        ]
        cat_map = {}
        for name, desc in categories_data:
            cat = db.query(Category).filter(Category.name == name).first()
            if not cat:
                cat = Category(name=name, description=desc)
                db.add(cat)
                db.flush()
                print(f"  [+] Created category: {name}")
            cat_map[name] = cat.id
        db.commit()

        # 4. Seed Regions
        regions_data = [
            ("North India", "North", "India", 0.28, 12.0),
            ("South India", "South", "India", 0.32, 18.0),
            ("East India", "East", "India", 0.15, 8.0),
            ("West India", "West", "India", 0.18, 14.0),
            ("Export", "Export", "Global", 0.07, 22.0),
        ]
        region_map = {}
        for name, short, country, weight, growth in regions_data:
            reg = db.query(Region).filter(Region.name == name).first()
            if not reg:
                reg = Region(name=name, short_name=short, country=country, market_weight=weight, historical_growth_pct=growth)
                db.add(reg)
                db.flush()
                print(f"  [+] Created region: {name}")
            region_map[name] = reg.id
        db.commit()

        # 5. Seed Customer Segments
        segments_data = [
            ("Hotels", 14.0, 0.22, "#0F4C81"),
            ("Hospitals", 22.0, 0.28, "#14B8A6"),
            ("Commercial Laundries", 10.0, 0.20, "#7c3aed"),
            ("Industrial", 8.0, 0.15, "#ea580c"),
            ("Textile", 12.0, 0.10, "#059669"),
            ("Government", 6.0, 0.05, "#dc2626"),
        ]
        segment_map = {}
        for name, growth, weight, color in segments_data:
            seg = db.query(CustomerSegment).filter(CustomerSegment.name == name).first()
            if not seg:
                seg = CustomerSegment(name=name, growth_pct=growth, market_weight=weight, color_hex=color)
                db.add(seg)
                db.flush()
                print(f"  [+] Created customer segment: {name}")
            segment_map[name] = seg.id
        db.commit()

        # 6. Seed Machine Catalog
        machines_data = [
            ("AXS15", "AXS15 Washer Extractor", "Washer Extractors", "15 kg", 285000, 198000, 21, "#0F4C81"),
            ("AXE20", "AXE20 Washer Extractor", "Washer Extractors", "20 kg", 345000, 241500, 25, "#1a6bb5"),
            ("D50", "Industrial Dryer D50", "Dryers", "50 kg", 195000, 136500, 18, "#14B8A6"),
            ("D80", "Industrial Dryer D80", "Dryers", "80 kg", 265000, 185500, 22, "#0d9488"),
            ("FI120", "Flatwork Ironer FI120", "Ironers", "120 cm", 425000, 297500, 30, "#7c3aed"),
            ("FI180", "Flatwork Ironer FI180", "Ironers", "180 cm", 585000, 409500, 35, "#5b21b6"),
            ("TW300", "Tunnel Washer TW300", "Tunnel Washers", "300 kg/hr", 1850000, 1295000, 60, "#ea580c"),
            ("DC50", "Dry Cleaning Machine DC50", "Dry Cleaning", "12 kg", 475000, 332500, 28, "#b45309"),
            ("HX25", "Hydro Extractor HX25", "Hydro Extractors", "25 kg", 165000, 115500, 15, "#059669"),
            ("FP10", "Finishing Press FP10", "Finishing", "10 kg/hr", 125000, 87500, 12, "#dc2626"),
        ]
        machine_map = {}
        for code, name, cat_name, cap, price, cost, lead, color in machines_data:
            m = db.query(Machine).filter(Machine.model_code == code).first()
            if not m:
                m = Machine(
                    model_code=code,
                    name=name,
                    category_id=cat_map[cat_name],
                    capacity=cap,
                    unit_price=price,
                    production_cost=cost,
                    lead_time_days=lead,
                    color_hex=color,
                    is_active=True
                )
                db.add(m)
                db.flush()
                print(f"  [+] Created machine model: {code} ({name})")
            machine_map[code] = m.id
        db.commit()

        # 7. Seed Components and Bill of Materials (BOM)
        components_data = [
            ("Electric Motors", "units", "Bharat Bijlee Ltd", 18500, 14, 2.5, 45),
            ("Stainless Steel Sheets (304)", "kg", "Jindal Stainless", 320, 7, 25.0, 1200),
            ("Heavy-duty Bearings", "sets", "SKF India", 4200, 21, 1.8, 12),
            ("Electrical Control Panels", "units", "Schneider Electric", 24500, 28, 1.2, 8),
            ("Variable Frequency Drives (VFD)", "units", "ABB India", 15500, 14, 1.5, 18),
            ("Perforated Wash Drums", "units", "In-house Fabrication", 35000, 10, 1.0, 15),
            ("Solenoid Water Valves", "units", "Danfoss", 2800, 14, 3.0, 35),
            ("High-temp Oil Seals", "units", "Freudenberg", 950, 7, 4.0, 60),
        ]
        for cname, unit, supplier, cost, lead, usage, stock in components_data:
            comp = db.query(Component).filter(Component.name == cname).first()
            if not comp:
                comp = Component(
                    name=cname,
                    unit=unit,
                    supplier=supplier,
                    unit_cost=cost,
                    lead_time_days=lead,
                    avg_daily_usage=usage
                )
                db.add(comp)
                db.flush()
                # Initial component stock
                cstock = ComponentStock(
                    component_id=comp.id,
                    current_stock=stock,
                    as_of_date=date.today()
                )
                db.add(cstock)
                print(f"  [+] Created component: {cname} (Stock: {stock})")
        db.commit()

        # 8. Seed BOM links
        all_comps = db.query(Component).all()
        comp_dict = {c.name: c.id for c in all_comps}
        for code, mid in machine_map.items():
            for comp_name in ["Electric Motors", "Stainless Steel Sheets (304)", "Heavy-duty Bearings", "Electrical Control Panels"]:
                if comp_name in comp_dict:
                    existing_bom = db.query(BOMItem).filter(BOMItem.machine_id == mid, BOMItem.component_id == comp_dict[comp_name]).first()
                    if not existing_bom:
                        b_item = BOMItem(machine_id=mid, component_id=comp_dict[comp_name], qty_per_unit=1)
                        db.add(b_item)
        db.commit()

        # 9. Seed Inventory Levels
        inv_data = {
            "AXS15": (12, 15, 8),
            "AXE20": (6, 10, 7),
            "D50": (18, 20, 10),
            "D80": (5, 8, 8),
            "FI120": (4, 6, 5),
            "FI180": (2, 4, 3),
            "TW300": (1, 2, 1),
            "DC50": (5, 6, 4),
            "HX25": (8, 12, 6),
            "FP10": (7, 8, 5),
        }
        for code, (stock, wip, safety) in inv_data.items():
            if code in machine_map:
                mid = machine_map[code]
                existing_inv = db.query(InventoryLevel).filter(InventoryLevel.machine_id == mid).first()
                if not existing_inv:
                    inv = InventoryLevel(
                        machine_id=mid,
                        current_stock=stock,
                        in_production=wip,
                        safety_stock=safety,
                        as_of_date=date.today()
                    )
                    db.add(inv)
        db.commit()

        # 10. Seed 24 Months of Historical Sales Orders
        order_count = db.query(Order).count()
        if order_count == 0:
            print("  [*] Generating 24 months of realistic historical sales orders...")
            import random
            random.seed(42)

            base_demands = {
                "AXS15": 18, "AXE20": 14, "D50": 22, "D80": 16, "FI120": 8,
                "FI180": 5, "TW300": 3, "DC50": 7, "HX25": 12, "FP10": 10
            }
            growth_rates = {
                "AXS15": 0.018, "AXE20": 0.022, "D50": 0.015, "D80": 0.017, "FI120": 0.020,
                "FI180": 0.019, "TW300": 0.025, "DC50": 0.016, "HX25": 0.012, "FP10": 0.010
            }
            seasonal_multipliers = [0.92, 0.95, 1.08, 1.15, 1.12, 0.88, 0.82, 0.90, 1.05, 1.18, 1.20, 1.10]

            region_ids = list(region_map.values())
            segment_ids = list(segment_map.values())

            today = date.today()
            orders_to_insert = []

            for month_idx in range(24, 0, -1):
                order_month_dt = today - timedelta(days=month_idx * 30)

                for code, mid in machine_map.items():
                    m_base = base_demands.get(code, 10)
                    m_growth = (1 + growth_rates.get(code, 0.015)) ** (24 - month_idx)
                    m_season = seasonal_multipliers[order_month_dt.month % 12]
                    monthly_units = max(1, int(round(m_base * m_growth * m_season)))

                    # Split units across 2 to 4 transactions
                    remaining_units = monthly_units
                    trans_count = random.randint(2, 4)
                    for t in range(trans_count):
                        if remaining_units <= 0:
                            break
                        qty = max(1, remaining_units if t == trans_count - 1 else random.randint(1, max(1, remaining_units // 2)))
                        remaining_units -= qty

                        day_offset = random.randint(1, 26)
                        trans_date = order_month_dt.replace(day=day_offset)

                        reg_id = random.choice(region_ids)
                        seg_id = random.choice(segment_ids)

                        orders_to_insert.append(
                            Order(
                                machine_id=mid,
                                region_id=reg_id,
                                segment_id=seg_id,
                                order_date=trans_date,
                                quantity=qty,
                                unit_price_at_sale=machines_data[[m[0] for m in machines_data].index(code)][4],
                                status="delivered" if month_idx > 1 else "confirmed"
                            )
                        )

            db.bulk_save_objects(orders_to_insert)
            db.commit()
            print(f"  [+] Seeded {len(orders_to_insert)} historical sales orders.")

        print("=" * 60)
        print("DATABASE INITIALIZATION COMPLETED SUCCESSFULLY")
        print("Default Admin Login:")
        print(f"  Email:    {settings.SEED_ADMIN_EMAIL}")
        print(f"  Password: {settings.SEED_ADMIN_PASSWORD}")
        print("=" * 60)

    except Exception as e:
        db.rollback()
        print(f"Seeding failed: {e}")
        raise e
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
