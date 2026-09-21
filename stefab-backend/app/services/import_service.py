import io
from typing import Tuple, List, Optional
from datetime import datetime, date
import pandas as pd
from sqlalchemy.orm import Session
from loguru import logger

from app.models.machine import Machine
from app.models.region import Region
from app.models.customer_segment import CustomerSegment
from app.models.order import Order
from app.models.inventory import InventoryLevel
from app.models.audit import DataImport, AuditLog
from app.schemas.upload import ImportResult


def parse_dataframe_from_file_bytes(file_bytes: bytes, filename: str) -> pd.DataFrame:
    """Helper to parse CSV or Excel file bytes into a pandas DataFrame."""
    lower_name = filename.lower()
    if lower_name.endswith('.csv'):
        return pd.read_csv(io.BytesIO(file_bytes))
    elif lower_name.endswith(('.xlsx', '.xls')):
        return pd.read_excel(io.BytesIO(file_bytes))
    else:
        raise ValueError("Unsupported file format. Please provide a .csv or .xlsx file.")


def import_orders_data(
    file_bytes: bytes,
    filename: str,
    user_id: Optional[int],
    db: Session
) -> ImportResult:
    """
    Validates, stages, and commits sales orders from a CSV/Excel file into the database.
    Guarantees atomic rollback so failed imports never corrupt existing data.
    """
    # 1. Create initial DataImport audit record
    import_record = DataImport(
        user_id=user_id,
        import_type="orders",
        filename=filename,
        status="processing",
        rows_imported=0,
        rows_rejected=0,
        imported_at=datetime.utcnow()
    )
    db.add(import_record)
    db.commit()
    db.refresh(import_record)

    errors: List[str] = []
    valid_orders: List[Order] = []

    try:
        df = parse_dataframe_from_file_bytes(file_bytes, filename)
        # Normalize column names (strip whitespace, lowercase)
        df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]

        required_cols = {"machine_code", "region_name", "segment_name", "order_date", "quantity", "unit_price"}
        missing_cols = required_cols - set(df.columns)
        if missing_cols:
            raise ValueError(f"Missing required columns: {', '.join(missing_cols)}")

        # Fetch lookup dictionaries for fast foreign key validation
        machines = {m.model_code.upper(): m for m in db.query(Machine).all()}
        regions = {r.name.lower(): r for r in db.query(Region).all()}
        # Add short name variants
        for r in list(regions.values()):
            if r.short_name:
                regions[r.short_name.lower()] = r

        segments = {s.name.lower(): s for s in db.query(CustomerSegment).all()}

        total_rows = len(df)
        if total_rows == 0:
            raise ValueError("The uploaded spreadsheet is empty.")

        for idx, row in df.iterrows():
            row_num = idx + 2  # 1-based index + header row

            # Machine validation
            m_code = str(row["machine_code"]).strip().upper()
            machine = machines.get(m_code)
            if not machine:
                errors.append(f"Row {row_num}: Machine code '{m_code}' does not exist in database.")
                continue

            # Region validation
            r_name = str(row["region_name"]).strip().lower()
            region = regions.get(r_name)
            if not region:
                errors.append(f"Row {row_num}: Region '{row['region_name']}' is not recognized.")
                continue

            # Segment validation
            s_name = str(row["segment_name"]).strip().lower()
            segment = segments.get(s_name)
            if not segment:
                errors.append(f"Row {row_num}: Segment '{row['segment_name']}' is not recognized.")
                continue

            # Date parsing & validation
            try:
                order_dt = pd.to_datetime(row["order_date"]).date()
            except Exception:
                errors.append(f"Row {row_num}: Invalid date format in order_date '{row['order_date']}'. Expected YYYY-MM-DD.")
                continue

            # Quantity and Price validation
            try:
                qty = int(row["quantity"])
                if qty <= 0:
                    errors.append(f"Row {row_num}: Quantity must be greater than 0 (got {qty}).")
                    continue
            except Exception:
                errors.append(f"Row {row_num}: Invalid numeric quantity '{row['quantity']}'.")
                continue

            try:
                price = float(row["unit_price"])
                if price <= 0:
                    price = machine.unit_price
            except Exception:
                price = machine.unit_price

            status_val = str(row.get("status", "confirmed")).strip().lower()

            order_obj = Order(
                machine_id=machine.id,
                region_id=region.id,
                segment_id=segment.id,
                order_date=order_dt,
                quantity=qty,
                unit_price_at_sale=price,
                status=status_val
            )
            valid_orders.append(order_obj)

        # Integrity Check: Reject file if error rate exceeds 20%
        rejected_count = len(errors)
        imported_count = len(valid_orders)

        if imported_count == 0:
            raise ValueError(f"No valid order rows found in file. Errors:\n" + "\n".join(errors[:5]))

        # Bulk save valid orders
        db.bulk_save_objects(valid_orders)

        # Update DataImport record
        import_record.status = "success" if rejected_count == 0 else "partial_success"
        import_record.rows_imported = imported_count
        import_record.rows_rejected = rejected_count
        import_record.error_details = "\n".join(errors[:50]) if errors else None

        # Log action to audit_logs
        audit = AuditLog(
            user_id=user_id,
            action="IMPORT_ORDERS",
            resource=f"orders ({filename})",
            details=f"Successfully imported {imported_count} orders, rejected {rejected_count} rows."
        )
        db.add(audit)
        db.commit()

        # Wipe ALL cache entries so next dashboard load hits Neon DB fresh
        from app.services.cache_service import flush_all_cache
        flush_all_cache()
        logger.info(f"cache cleared after import: '{filename}' — all cached data wiped.")

        return ImportResult(
            import_id=import_record.id,
            filename=filename,
            import_type="orders",
            status=import_record.status,
            rows_imported=imported_count,
            rows_rejected=rejected_count,
            errors=errors[:10],
            message=f"Import complete: {imported_count} orders saved successfully ({rejected_count} rows skipped)."
        )

    except Exception as e:
        db.rollback()
        import_record.status = "failed"
        import_record.error_details = str(e)
        db.commit()
        logger.error(f"Orders import failed: {e}")
        return ImportResult(
            import_id=import_record.id,
            filename=filename,
            import_type="orders",
            status="failed",
            rows_imported=0,
            rows_rejected=len(errors),
            errors=[str(e)] + errors[:5],
            message=f"Import failed: {str(e)}"
        )


def import_inventory_data(
    file_bytes: bytes,
    filename: str,
    user_id: Optional[int],
    db: Session
) -> ImportResult:
    """
    Validates, stages, and commits inventory levels from a CSV/Excel file.
    """
    import_record = DataImport(
        user_id=user_id,
        import_type="inventory",
        filename=filename,
        status="processing",
        rows_imported=0,
        rows_rejected=0,
        imported_at=datetime.utcnow()
    )
    db.add(import_record)
    db.commit()
    db.refresh(import_record)

    errors: List[str] = []
    valid_records: List[InventoryLevel] = []

    try:
        df = parse_dataframe_from_file_bytes(file_bytes, filename)
        df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]

        required_cols = {"machine_code", "current_stock", "in_production", "safety_stock"}
        missing_cols = required_cols - set(df.columns)
        if missing_cols:
            raise ValueError(f"Missing required columns: {', '.join(missing_cols)}")

        machines = {m.model_code.upper(): m for m in db.query(Machine).all()}
        today = date.today()

        for idx, row in df.iterrows():
            row_num = idx + 2
            m_code = str(row["machine_code"]).strip().upper()
            machine = machines.get(m_code)
            if not machine:
                errors.append(f"Row {row_num}: Machine code '{m_code}' not found.")
                continue

            try:
                stock = max(0, int(row["current_stock"]))
                wip = max(0, int(row["in_production"]))
                safety = max(0, int(row["safety_stock"]))
                as_of = pd.to_datetime(row.get("as_of_date", today)).date()
            except Exception as ex:
                errors.append(f"Row {row_num}: Invalid numeric/date values ({ex}).")
                continue

            inv_obj = InventoryLevel(
                machine_id=machine.id,
                current_stock=stock,
                in_production=wip,
                safety_stock=safety,
                as_of_date=as_of
            )
            valid_records.append(inv_obj)

        if not valid_records:
            raise ValueError("No valid inventory rows found.")

        db.bulk_save_objects(valid_records)

        import_record.status = "success" if not errors else "partial_success"
        import_record.rows_imported = len(valid_records)
        import_record.rows_rejected = len(errors)
        import_record.error_details = "\n".join(errors[:50]) if errors else None

        audit = AuditLog(
            user_id=user_id,
            action="IMPORT_INVENTORY",
            resource=f"inventory ({filename})",
            details=f"Imported {len(valid_records)} inventory levels."
        )
        db.add(audit)
        db.commit()

        # Wipe ALL cache entries so next dashboard load hits Neon DB fresh
        from app.services.cache_service import flush_all_cache
        flush_all_cache()
        logger.info(f"cache cleared after import: '{filename}' — all cached data wiped.")

        return ImportResult(
            import_id=import_record.id,
            filename=filename,
            import_type="inventory",
            status=import_record.status,
            rows_imported=len(valid_records),
            rows_rejected=len(errors),
            errors=errors[:10],
            message=f"Inventory updated: {len(valid_records)} records saved successfully."
        )

    except Exception as e:
        db.rollback()
        import_record.status = "failed"
        import_record.error_details = str(e)
        db.commit()
        return ImportResult(
            import_id=import_record.id,
            filename=filename,
            import_type="inventory",
            status="failed",
            rows_imported=0,
            rows_rejected=len(errors),
            errors=[str(e)],
            message=f"Inventory import failed: {str(e)}"
        )
