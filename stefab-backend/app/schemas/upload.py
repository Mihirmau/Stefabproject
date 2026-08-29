from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel


class ImportResult(BaseModel):
    import_id: int
    filename: str
    import_type: str
    status: str
    rows_imported: int
    rows_rejected: int
    errors: List[str]
    message: str


class ImportHistoryResponse(BaseModel):
    id: int
    filename: str
    import_type: str
    status: str
    rows_imported: int
    rows_rejected: int
    error_details: Optional[str] = None
    imported_at: datetime
    user_email: Optional[str] = None

    class Config:
        from_attributes = True
