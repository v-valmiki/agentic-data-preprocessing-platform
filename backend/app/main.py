# backend/app/main.py

from fastapi import FastAPI, UploadFile, File, Depends, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import pandas as pd
import io
from datetime import datetime
import time
import os
import re

from .database import get_db, init_db
from .models import Dataset, Operation, Visualization, Workflow
from .schemas import (
    DatasetResponse, CommandRequest, CommandResponse,
    HistoryResponse, VisualizationRequest, VisualizationResponse,
    WorkflowCreate, WorkflowUpdate, WorkflowResponse, WorkflowListResponse,
    RecommendedPromptsResponse
)
from .agent import DataPreprocessingAgent
from .operations import DataProcessor

app = FastAPI(
    title="Agentic Data Preprocessing Assistant",
    description="AI-powered data cleaning and analysis",
    version="2.0.0"
)

default_origins = "http://localhost:3000,http://127.0.0.1:3000"
cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", default_origins).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    init_db()
    print("✅ Database initialized")

agent = DataPreprocessingAgent()
processor = DataProcessor()

# ==================== UTILITY FUNCTIONS ====================

def extract_pandas_function(code: str) -> str:
    """
    Extract the main pandas function from generated code.
    """
    # Common pandas operations
    patterns = [
        r'df\.dropna\(',
        r'df\.drop_duplicates\(',
        r'df\.fillna\(',
        r'df\.drop\(',
        r'df\.rename\(',
        r'df\.sort_values\(',
        r'df\.groupby\(',
        r'df\.merge\(',
        r'df\.concat\(',
        r'pd\.cut\(',
        r'pd\.to_datetime\(',
        r'df\[.*\]\.str\.',
        r'df\[.*\]\.astype\(',
    ]
    
    for pattern in patterns:
        match = re.search(pattern, code)
        if match:
            func_name = match.group(0).replace('df.', '').replace('pd.', '').replace('(', '')
            return func_name
    
    return "custom_operation"

# ==================== WORKFLOW ENDPOINTS ====================

@app.post("/workflows", response_model=WorkflowResponse)
async def create_workflow(
    workflow: WorkflowCreate,
    db: Session = Depends(get_db)
):
    """
    Create a new workflow from an uploaded dataset.
    """
    new_workflow = Workflow(
        title=workflow.title,
        description=workflow.description,
        original_filename=workflow.original_filename,
        original_dataset_id=workflow.original_dataset_id,
        current_dataset_id=workflow.original_dataset_id,
        total_operations=0,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
        is_active=True
    )
    
    db.add(new_workflow)
    db.commit()
    db.refresh(new_workflow)
    
    # Update dataset with workflow_id
    dataset = db.query(Dataset).filter(Dataset.id == workflow.original_dataset_id).first()
    if dataset:
        dataset.workflow_id = new_workflow.id
        db.commit()
    
    return new_workflow


@app.get("/workflows", response_model=WorkflowListResponse)
async def list_workflows(
    active_only: bool = True,
    db: Session = Depends(get_db)
):
    """
    List all workflows.
    """
    query = db.query(Workflow)
    
    if active_only:
        query = query.filter(Workflow.is_active == True)
    
    workflows = query.order_by(Workflow.updated_at.desc()).all()
    
    return WorkflowListResponse(
        workflows=workflows,
        total=len(workflows)
    )


@app.get("/workflows/{workflow_id}", response_model=WorkflowResponse)
async def get_workflow(
    workflow_id: int,
    db: Session = Depends(get_db)
):
    """
    Get a specific workflow.
    """
    workflow = db.query(Workflow).filter(Workflow.id == workflow_id).first()
    
    if not workflow:
        raise HTTPException(404, "Workflow not found")
    
    return workflow


@app.patch("/workflows/{workflow_id}", response_model=WorkflowResponse)
async def update_workflow(
    workflow_id: int,
    update: WorkflowUpdate,
    db: Session = Depends(get_db)
):
    """
    Update workflow title or description.
    """
    workflow = db.query(Workflow).filter(Workflow.id == workflow_id).first()
    
    if not workflow:
        raise HTTPException(404, "Workflow not found")
    
    if update.title is not None:
        workflow.title = update.title
    if update.description is not None:
        workflow.description = update.description
    
    workflow.updated_at = datetime.utcnow()
    
    db.commit()
    db.refresh(workflow)
    
    return workflow


@app.delete("/workflows/{workflow_id}")
async def delete_workflow(
    workflow_id: int,
    db: Session = Depends(get_db)
):
    """
    Soft delete a workflow (mark as inactive).
    """
    workflow = db.query(Workflow).filter(Workflow.id == workflow_id).first()
    
    if not workflow:
        raise HTTPException(404, "Workflow not found")
    
    workflow.is_active = False
    db.commit()
    
    return {"message": "Workflow deleted successfully"}


@app.get("/workflows/{workflow_id}/operations")
async def get_workflow_operations(
    workflow_id: int,
    db: Session = Depends(get_db)
):
    """
    Get all operations for a workflow with detailed log.
    """
    operations = db.query(Operation).filter(
        Operation.workflow_id == workflow_id
    ).order_by(Operation.version.asc()).all()
    
    operations_data = [
        {
            "id": op.id,
            "version": op.version,
            "command": op.command,
            "description": op.description,
            "pandas_function": op.pandas_function,
            "code": op.code_executed,
            "status": op.status,
            "execution_time": op.execution_time,
            "created_at": op.created_at.isoformat(),
            "result_dataset_id": op.result_dataset_id,
            "error_message": op.error_message
        }
        for op in operations
    ]
    
    return {
        "operations": operations_data,
        "total": len(operations_data)
    }


@app.post("/recommend-prompts", response_model=RecommendedPromptsResponse)
async def get_recommended_prompts(
    dataset_id: int,
    db: Session = Depends(get_db)
):
    """
    Generate smart recommended prompts based on dataset characteristics.
    """
    dataset = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    
    if not dataset:
        raise HTTPException(404, "Dataset not found")
    
    df = processor.json_to_dataframe(dataset.data_json)
    
    prompts = []
    summary = {}
    
    # Analyze dataset
    null_cols = df.columns[df.isnull().any()].tolist()
    numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
    object_cols = df.select_dtypes(include=['object']).columns.tolist()
    has_duplicates = df.duplicated().any()
    
    summary = {
        "rows": len(df),
        "columns": len(df.columns),
        "numeric_columns": numeric_cols,
        "text_columns": object_cols,
        "columns_with_nulls": null_cols,
        "has_duplicates": bool(has_duplicates)
    }
    
    # Generate smart prompts based on data
    if null_cols:
        prompts.append(f"Remove rows with missing values in {null_cols[0]}")
        prompts.append("Fill missing values with column mean")
    
    if has_duplicates:
        prompts.append("Remove duplicate rows")
    
    if numeric_cols:
        if len(numeric_cols) >= 2:
            prompts.append(f"Create scatter plot of {numeric_cols[0]} vs {numeric_cols[1]}")
        prompts.append(f"Filter rows where {numeric_cols[0]} is greater than average")
    
    if object_cols and numeric_cols:
        prompts.append(f"Group by {object_cols[0]} and calculate average {numeric_cols[0]}")
    
    if numeric_cols:
        prompts.append(f"Standardize the {numeric_cols[0]} column (z-score normalization)")
    
    if object_cols:
        prompts.append(f"Convert {object_cols[0]} to lowercase")
    
    # Add general prompts
    prompts.extend([
        "Show summary statistics for all numeric columns",
        "Sort data by the first column in descending order"
    ])
    
    return RecommendedPromptsResponse(
        prompts=prompts[:8],  # Limit to 8 prompts
        dataset_summary=summary
    )


# ==================== EXISTING ENDPOINTS (UPDATED) ====================

@app.post("/upload", response_model=DatasetResponse)
async def upload_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Upload a CSV or Excel file.
    """
    content = await file.read()
    
    try:
        if file.filename.endswith('.csv'):
            df = pd.read_csv(io.BytesIO(content))
        elif file.filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(io.BytesIO(content))
        else:
            raise HTTPException(400, "Unsupported file type")
    except Exception as e:
        raise HTTPException(400, f"Failed to parse file: {str(e)}")
    
    data_json = processor.dataframe_to_json(df)
    
    dataset = Dataset(
        filename=file.filename,
        data_json=data_json,
        rows=len(df),
        columns=len(df.columns),
        created_at=datetime.utcnow()
    )
    
    db.add(dataset)
    db.commit()
    db.refresh(dataset)
    
    preview = processor.dataframe_to_dict(df, max_rows=10)
    column_info = {col: str(dtype) for col, dtype in df.dtypes.items()}
    
    return DatasetResponse(
        id=dataset.id,
        filename=dataset.filename,
        rows=dataset.rows,
        columns=dataset.columns,
        preview=preview,
        column_info=column_info,
        created_at=dataset.created_at
    )


@app.post("/command", response_model=CommandResponse)
async def execute_command(
    request: CommandRequest,
    x_openai_api_key: str | None = Header(default=None),
    db: Session = Depends(get_db)
):
    """
    Execute command with workflow tracking.
    """
    start_time = time.time()
    
    try:
        dataset = db.query(Dataset).filter(Dataset.id == request.dataset_id).first()
        if not dataset:
            raise HTTPException(404, "Dataset not found")
        
        df = processor.json_to_dataframe(dataset.data_json)
        df_info = processor.get_dataframe_info(df)
        
        operation = agent.parse_command(request.command, df_info, api_key=x_openai_api_key)

        if operation.intent == "visualize":
            raise HTTPException(
                400,
                "For charts and visualizations, please use the Visualization Panel below."
            )
        
        is_safe, safety_reason = agent.validate_code(operation.code, df_info['columns'])
        if not is_safe:
            raise HTTPException(400, f"Unsafe operation: {safety_reason}")
        
        result_df, metadata = processor.execute_operation(df, operation.code)
        
        new_data_json = processor.dataframe_to_json(result_df)
        new_dataset = Dataset(
            filename=dataset.filename,
            data_json=new_data_json,
            rows=len(result_df),
            columns=len(result_df.columns),
            workflow_id=request.workflow_id,
            created_at=datetime.utcnow()
        )
        db.add(new_dataset)
        db.commit()
        db.refresh(new_dataset)
        
        # Determine version number
        if request.workflow_id:
            version_count = db.query(Operation).filter(
                Operation.workflow_id == request.workflow_id
            ).count()
            version = version_count + 1
        else:
            version = 1
        
        # Extract pandas function
        pandas_func = extract_pandas_function(operation.code)
        
        execution_time = time.time() - start_time
        operation_log = Operation(
            workflow_id=request.workflow_id,
            dataset_id=dataset.id,
            command=request.command,
            code_executed=operation.code,
            description=operation.description,
            pandas_function=pandas_func,
            status="success",
            execution_time=execution_time,
            result_dataset_id=new_dataset.id,
            version=version
        )
        db.add(operation_log)
        
        # Update workflow
        if request.workflow_id:
            workflow = db.query(Workflow).filter(Workflow.id == request.workflow_id).first()
            if workflow:
                workflow.current_dataset_id = new_dataset.id
                workflow.total_operations += 1
                workflow.updated_at = datetime.utcnow()
        
        db.commit()
        db.refresh(operation_log)
        
        preview = processor.dataframe_to_dict(result_df, max_rows=10)
        
        return CommandResponse(
            success=True,
            new_dataset_id=new_dataset.id,
            operation_id=operation_log.id,
            description=operation.description,
            code_executed=operation.code,
            pandas_function=pandas_func,
            version=version,
            metadata=metadata,
            preview=preview
        )
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        import traceback
        traceback.print_exc()
        
        operation_log = Operation(
            workflow_id=request.workflow_id,
            dataset_id=request.dataset_id,
            command=request.command,
            code_executed="",
            description=f"Failed: {str(e)}",
            pandas_function="error",
            status="error",
            error_message=str(e),
            execution_time=time.time() - start_time,
            version=1
        )
        db.add(operation_log)
        db.commit()
        db.refresh(operation_log)
        
        return CommandResponse(
            success=False,
            new_dataset_id=None,
            operation_id=operation_log.id,
            description=f"Operation failed: {str(e)}",
            code_executed="",
            pandas_function="error",
            version=1,
            metadata={},
            preview=[],
            error=str(e)
        )

# backend/app/main.py
# Add these endpoints after the @app.post("/command") endpoint

@app.get("/history/{dataset_id}")
async def get_history(dataset_id: int, db: Session = Depends(get_db)):
    """
    Get operation history for a dataset.
    NOTE: This is legacy - use /workflows/{workflow_id}/operations instead
    """
    operations = db.query(Operation).filter(
        Operation.dataset_id == dataset_id
    ).order_by(Operation.created_at.desc()).all()
    
    operations_data = [
        {
            "id": op.id,
            "command": op.command,
            "description": op.description,
            "code": op.code_executed,
            "status": op.status,
            "execution_time": op.execution_time,
            "created_at": op.created_at.isoformat(),
            "result_dataset_id": op.result_dataset_id
        }
        for op in operations
    ]
    
    return {
        "operations": operations_data,
        "total_operations": len(operations_data)
    }


@app.get("/dataset/{dataset_id}")
async def get_dataset(dataset_id: int, db: Session = Depends(get_db)):
    """
    Retrieve a specific dataset version.
    """
    dataset = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    
    if not dataset:
        raise HTTPException(404, "Dataset not found")
    
    df = processor.json_to_dataframe(dataset.data_json)
    preview = processor.dataframe_to_dict(df, max_rows=100)
    column_info = {col: str(dtype) for col, dtype in df.dtypes.items()}
    
    return {
        "id": dataset.id,
        "filename": dataset.filename,
        "rows": dataset.rows,
        "columns": dataset.columns,
        "preview": preview,
        "column_info": column_info,
        "created_at": dataset.created_at.isoformat(),
        "workflow_id": dataset.workflow_id
    }


@app.get("/download/{dataset_id}")
async def download_dataset(
    dataset_id: int,
    format: str = "csv",
    db: Session = Depends(get_db)
):
    """
    Download a dataset as CSV or Excel.
    """
    from fastapi.responses import StreamingResponse
    
    dataset = db.query(Dataset).filter(Dataset.id == dataset_id).first()
    
    if not dataset:
        raise HTTPException(404, "Dataset not found")
    
    df = processor.json_to_dataframe(dataset.data_json)
    
    if format == "csv":
        output = io.StringIO()
        df.to_csv(output, index=False)
        output.seek(0)
        
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={
                "Content-Disposition": f"attachment; filename={dataset.filename}"
            }
        )
    
    elif format == "excel":
        output = io.BytesIO()
        df.to_excel(output, index=False, engine='openpyxl')
        output.seek(0)
        
        filename = dataset.filename.replace('.csv', '.xlsx')
        
        return StreamingResponse(
            output,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={
                "Content-Disposition": f"attachment; filename={filename}"
            }
        )
    
    else:
        raise HTTPException(400, "Invalid format. Use 'csv' or 'excel'")


@app.post("/visualize", response_model=VisualizationResponse)
async def create_visualization_endpoint(
    request: VisualizationRequest,
    db: Session = Depends(get_db)
):
    """
    Generate a chart from dataset.
    """
    dataset = db.query(Dataset).filter(Dataset.id == request.dataset_id).first()
    
    if not dataset:
        raise HTTPException(404, "Dataset not found")
    
    df = processor.json_to_dataframe(dataset.data_json)
    
    # Validate columns exist
    if request.x_column not in df.columns:
        raise HTTPException(400, f"Column '{request.x_column}' not found")
    
    if request.y_column and request.y_column not in df.columns:
        raise HTTPException(400, f"Column '{request.y_column}' not found")
    
    try:
        # Generate chart
        chart_config = {
            'type': request.chart_type,
            'x': request.x_column,
            'y': request.y_column,
            'title': request.title or f"{request.chart_type.title()} Chart"
        }
        
        image_base64 = processor.create_visualization(df, chart_config)
        
        # Save to database
        viz = Visualization(
            dataset_id=request.dataset_id,
            workflow_id = dataset.workflow_id,
            chart_type=request.chart_type,
            image_data=image_base64,
            config_json=str(chart_config),
            created_at=datetime.utcnow()
            )
        db.add(viz)
        db.commit()
        db.refresh(viz)

        return VisualizationResponse(
            visualization_id=viz.id,
            image_base64=image_base64,
            chart_type=request.chart_type,
            created_at=viz.created_at
        )

    except Exception as e:
        raise HTTPException(500, f"Visualization failed: {str(e)}")

@app.get("/datasets")
async def list_datasets(db: Session = Depends(get_db)):
    """
    List all datasets (for debugging or future features).
    """
    datasets = db.query(Dataset).order_by(Dataset.created_at.desc()).all()
    return {
        "datasets": [
            {
                "id": ds.id,
                "filename": ds.filename,
                "rows": ds.rows,
                "columns": ds.columns,
                "workflow_id": ds.workflow_id,
                "created_at": ds.created_at.isoformat()
            }
            for ds in datasets
        ]
    }


# Keep existing endpoints: /history, /dataset, /download, /visualize, /datasets

@app.get("/")
async def root():
    return {
        "message": "Agentic Data Preprocessing Assistant API v2.0",
        "status": "running"
    }
