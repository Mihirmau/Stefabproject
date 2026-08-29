from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload
from math import ceil

from app.database import get_db
from app.models.machine import Machine
from app.models.category import Category
from app.models.user import User, UserRole
from app.schemas.machine import MachineResponse, MachineCreate, MachineUpdate, CategoryResponse
from app.schemas.common import PaginatedResponse
from app.utils.auth import get_current_user, require_role

router = APIRouter(prefix="/machines", tags=["Machines"])


@router.get("", response_model=PaginatedResponse[MachineResponse])
def list_machines(
    page: int = Query(1, ge=1, description="Page number"),
    per_page: int = Query(20, ge=1, le=100, description="Items per page"),
    category_id: Optional[int] = Query(None, description="Filter by category"),
    is_active: Optional[bool] = Query(None, description="Filter by active status"),
    search: Optional[str] = Query(None, description="Search by code or name"),
    db: Session = Depends(get_db)
):
    """
    List all machine product models with pagination, search, and category eager loading.
    """
    query = db.query(Machine).options(joinedload(Machine.category))

    if category_id:
        query = query.filter(Machine.category_id == category_id)
    if is_active is not None:
        query = query.filter(Machine.is_active == is_active)
    if search:
        search_pattern = f"%{search.strip()}%"
        query = query.filter(
            (Machine.model_code.ilike(search_pattern)) | (Machine.name.ilike(search_pattern))
        )

    total = query.count()
    offset = (page - 1) * per_page
    machines = query.order_by(Machine.id.asc()).offset(offset).limit(per_page).all()

    items = [
        MachineResponse(
            id=m.id,
            model_code=m.model_code,
            name=m.name,
            category_id=m.category_id,
            category_name=m.category.name if m.category else None,
            capacity=m.capacity,
            unit_price=m.unit_price,
            production_cost=m.production_cost,
            lead_time_days=m.lead_time_days,
            color_hex=m.color_hex,
            is_active=m.is_active
        )
        for m in machines
    ]

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        per_page=per_page,
        pages=ceil(total / per_page) if per_page else 1
    )


@router.get("/categories", response_model=List[CategoryResponse])
def list_categories(db: Session = Depends(get_db)):
    """
    List all machine categories.
    """
    categories = db.query(Category).order_by(Category.name.asc()).all()
    return categories


@router.get("/{machine_id}", response_model=MachineResponse)
def get_machine_detail(machine_id: int, db: Session = Depends(get_db)):
    """
    Get detailed machine specification by ID.
    """
    machine = db.query(Machine).options(joinedload(Machine.category)).filter(Machine.id == machine_id).first()
    if not machine:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Machine not found")

    return MachineResponse(
        id=machine.id,
        model_code=machine.model_code,
        name=machine.name,
        category_id=machine.category_id,
        category_name=machine.category.name if machine.category else None,
        capacity=machine.capacity,
        unit_price=machine.unit_price,
        production_cost=machine.production_cost,
        lead_time_days=machine.lead_time_days,
        color_hex=machine.color_hex,
        is_active=machine.is_active
    )


@router.post("", response_model=MachineResponse, status_code=status.HTTP_201_CREATED)
def create_machine(
    body: MachineCreate,
    current_user: User = Depends(require_role([UserRole.ADMIN])),
    db: Session = Depends(get_db)
):
    """
    Add a new machine model to the catalog (Admin only).
    """
    existing = db.query(Machine).filter(Machine.model_code == body.model_code.upper()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Machine model code already exists")

    machine = Machine(
        model_code=body.model_code.upper().strip(),
        name=body.name.strip(),
        category_id=body.category_id,
        capacity=body.capacity.strip(),
        unit_price=body.unit_price,
        production_cost=body.production_cost,
        lead_time_days=body.lead_time_days,
        color_hex=body.color_hex,
        is_active=body.is_active
    )
    db.add(machine)
    db.commit()
    db.refresh(machine)
    return machine
