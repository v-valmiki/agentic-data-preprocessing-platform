# backend/app/models.py

from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Float, Boolean
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from datetime import datetime

Base = declarative_base()

class Workflow(Base):
    """
    Represents a data processing workflow (a series of operations on a dataset).
    """
    __tablename__ = "workflows"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, default="Untitled Workflow")
    description = Column(Text, nullable=True)
    
    # Original dataset info
    original_filename = Column(String)
    original_dataset_id = Column(Integer, ForeignKey("datasets.id"))
    
    # Current dataset (after all operations)
    current_dataset_id = Column(Integer, ForeignKey("datasets.id"))
    
    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Statistics
    total_operations = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    
    # Relationships
    operations = relationship("Operation", back_populates="workflow", foreign_keys="Operation.workflow_id")


class Dataset(Base):
    """
    Stores each version of the dataset.
    """
    __tablename__ = "datasets"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String, default="default_user")
    filename = Column(String)
    data_json = Column(Text)
    rows = Column(Integer)
    columns = Column(Integer)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationship to workflow
    workflow_id = Column(Integer, ForeignKey("workflows.id"), nullable=True)


class Operation(Base):
    """
    Logs every transformation applied to datasets.
    """
    __tablename__ = "operations"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Link to workflow
    workflow_id = Column(Integer, ForeignKey("workflows.id"))
    
    # Which dataset version was this applied to?
    dataset_id = Column(Integer, ForeignKey("datasets.id"))
    
    # The natural language command user typed
    command = Column(String)
    
    # The actual Python code that was executed
    code_executed = Column(Text)
    
    # Human-readable description of what happened
    description = Column(Text)
    
    # Pandas function used (extracted from code)
    pandas_function = Column(String, nullable=True)
    
    # Status
    status = Column(String)  # "success", "error"
    error_message = Column(Text, nullable=True)
    
    # Performance
    execution_time = Column(Float)
    
    # Result
    result_dataset_id = Column(Integer, ForeignKey("datasets.id"), nullable=True)
    
    # Version number within workflow
    version = Column(Integer, default=1)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    workflow = relationship("Workflow", back_populates="operations", foreign_keys=[workflow_id])
    dataset = relationship("Dataset", foreign_keys=[dataset_id])


class Visualization(Base):
    """
    Stores generated charts and plots.
    """
    __tablename__ = "visualizations"
    
    id = Column(Integer, primary_key=True, index=True)
    dataset_id = Column(Integer, ForeignKey("datasets.id"))
    workflow_id = Column(Integer, ForeignKey("workflows.id"), nullable=True)
    
    chart_type = Column(String)
    image_data = Column(Text)
    config_json = Column(Text)
    
    created_at = Column(DateTime, default=datetime.utcnow)