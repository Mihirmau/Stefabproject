from typing import List
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.audit import DataImport
from app.models.user import User, UserRole
from app.schemas.upload import ImportResult, ImportHistoryResponse
from app.services.import_service import import_orders_data, import_inventory_data
from app.utils.auth import get_current_user, require_role

router = APIRouter(prefix="/upload", tags=["Data Import Pipeline"])


@router.post("/orders", response_model=ImportResult)
async def upload_sales_orders(
    file: UploadFile = File(...),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.PRODUCTION_MANAGER])),
    db: Session = Depends(get_db)
):
    """
    Import historical or batch sales orders from CSV or Excel (.xlsx).
    Validates machine codes, regional data, and dates before committing.
    """
    if not file.filename.lower().endswith(('.csv', '.xlsx', '.xls')):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only .csv and .xlsx files are supported."
        )

    file_bytes = await file.read()
    if len(file_bytes) > 25 * 1024 * 1024:  # 25 MB max limit
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File size exceeds maximum allowable limit of 25MB."
        )

    return import_orders_data(file_bytes, file.filename, current_user.id, db)


@router.post("/inventory", response_model=ImportResult)
async def upload_inventory_levels(
    file: UploadFile = File(...),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.PROCUREMENT, UserRole.PRODUCTION_MANAGER])),
    db: Session = Depends(get_db)
):
    """
    Import inventory stock snapshots from CSV or Excel (.xlsx).
    """
    if not file.filename.lower().endswith(('.csv', '.xlsx', '.xls')):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only .csv and .xlsx files are supported."
        )

    file_bytes = await file.read()
    return import_inventory_data(file_bytes, file.filename, current_user.id, db)


@router.get("/history", response_model=List[ImportHistoryResponse])
def get_import_history(
    limit: int = 20,
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.PRODUCTION_MANAGER])),
    db: Session = Depends(get_db)
):
    """
    Returns audit history of past file imports and validation outcomes.
    """
    records = db.query(DataImport).order_by(DataImport.imported_at.desc()).limit(limit).all()
    results = []
    for r in records:
        results.append(
            ImportHistoryResponse(
                id=r.id,
                filename=r.filename,
                import_type=r.import_type,
                status=r.status,
                rows_imported=r.rows_imported,
                rows_rejected=r.rows_rejected,
                error_details=r.error_details,
                imported_at=r.imported_at,
                user_email=r.user.email if r.user else None
            )
        )
    return results


@router.get("/template/orders")
def download_orders_template():
    """
    Download a sample CSV template with correct headers for Sales Orders.
    """
    csv_content = (
        "machine_code,region_name,segment_name,order_date,quantity,unit_price,status\n"
        "AXS15,North India,Hotels,2026-07-15,4,285000,confirmed\n"
        "AXE20,South India,Hospitals,2026-07-18,2,345000,confirmed\n"
        "D50,West India,Commercial Laundries,2026-07-20,5,195000,confirmed\n"
        "FI120,East India,Textile,2026-07-22,1,425000,confirmed\n"
        "TW300,Export,Industrial,2026-07-25,1,1850000,confirmed\n"
    )
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=stefab_sales_orders_template.csv"}
    )


@router.get("/template/inventory")
def download_inventory_template():
    """
    Download a sample CSV template for Inventory Levels.
    """
    csv_content = (
        "machine_code,current_stock,in_production,safety_stock,as_of_date\n"
        "AXS15,12,15,8,2026-08-01\n"
        "AXE20,6,10,7,2026-08-01\n"
        "D50,18,20,10,2026-08-01\n"
        "D80,5,8,8,2026-08-01\n"
        "FI120,4,6,5,2026-08-01\n"
        "FI180,2,4,3,2026-08-01\n"
        "TW300,1,2,1,2026-08-01\n"
        "DC50,5,6,4,2026-08-01\n"
        "HX25,8,12,6,2026-08-01\n"
        "FP10,7,8,5,2026-08-01\n"
    )
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=stefab_inventory_template.csv"}
    )
