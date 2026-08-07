# backend/app/schemas.py

from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from datetime import datetime

class DatasetUpload(BaseModel):
    """Request body when uploading a file"""
    filename: str
    user_id: Optional[str] = "default_user"

class DatasetResponse(BaseModel):
    """Response after uploading or processing"""
    id: int
    filename: str
    rows: int
    columns: int
    preview: List[Dict[str, Any]]
    column_info: Dict[str, str]
    created_at: datetime
    
    class Config:
        from_attributes = True

class CommandRequest(BaseModel):
    """Request body for natural language command"""
    dataset_id: int
    workflow_id: Optional[int] = None
    command: str
    user_id: Optional[str] = "default_user"

class CommandResponse(BaseModel):
    """Response after executing command"""
    success: bool
    new_dataset_id: Optional[int]
    operation_id: int
    description: str
    code_executed: str
    pandas_function: Optional[str]
    version: int
    metadata: Dict[str, Any]
    preview: List[Dict[str, Any]]
    error: Optional[str] = None

class HistoryResponse(BaseModel):
    """Response containing operation history"""
    operations: List[Dict[str, Any]]
    total_operations: int

class VisualizationRequest(BaseModel):
    """Request body for creating a chart"""
    dataset_id: int
    chart_type: str
    x_column: str
    y_column: Optional[str] = None
    title: Optional[str] = None

class VisualizationResponse(BaseModel):
    """Response with chart image"""
    visualization_id: int
    image_base64: str
    chart_type: str
    created_at: datetime

# ==================== NEW: Workflow Schemas ====================

class WorkflowCreate(BaseModel):
    """Create a new workflow"""
    title: Optional[str] = "Untitled Workflow"
    description: Optional[str] = None
    original_filename: str
    original_dataset_id: int

class WorkflowUpdate(BaseModel):
    """Update workflow metadata"""
    title: Optional[str] = None
    description: Optional[str] = None

class WorkflowResponse(BaseModel):
    """Workflow information"""
    id: int
    title: str
    description: Optional[str]
    original_filename: str
    original_dataset_id: int
    current_dataset_id: Optional[int]
    total_operations: int
    created_at: datetime
    updated_at: datetime
    is_active: bool
    
    class Config:
        from_attributes = True

class WorkflowListResponse(BaseModel):
    """List of all workflows"""
    workflows: List[WorkflowResponse]
    total: int

class RecommendedPromptsResponse(BaseModel):
    """AI-generated prompts based on dataset"""
    prompts: List[str]
    dataset_summary: Dict[str, Any]