# backend/app/operations.py

import pandas as pd
import numpy as np
import io
import json
from typing import Dict, Any
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import base64

class DataProcessor:
    """
    Memory-efficient data processing.
    """
    
    @staticmethod
    def convert_to_serializable(obj):
        """
        Convert numpy/pandas types to native Python types for JSON serialization.
        """
        if isinstance(obj, (np.integer, np.int64, np.int32)):
            return int(obj)
        elif isinstance(obj, (np.floating, np.float64, np.float32)):
            return float(obj)
        elif isinstance(obj, np.bool_):
            return bool(obj)
        elif isinstance(obj, np.ndarray):
            return obj.tolist()
        elif pd.isna(obj):
            return None
        return obj
    
    @staticmethod
    def dataframe_to_dict(df: pd.DataFrame, max_rows: int = None) -> list:
        """
        Convert dataframe to list of dicts with proper type conversion.
        """
        if max_rows and len(df) > max_rows:
            df = df.head(max_rows)
        
        # Convert to dict with proper type handling
        records = df.to_dict(orient='records')
        
        # Convert numpy types to native Python types
        serializable_records = []
        for record in records:
            serializable_record = {
                key: DataProcessor.convert_to_serializable(value)
                for key, value in record.items()
            }
            serializable_records.append(serializable_record)
        
        return serializable_records
    
    @staticmethod
    @staticmethod
    def execute_operation(df: pd.DataFrame, code: str) -> tuple[pd.DataFrame, Dict[str, Any]]:
        """
        Execute pandas code with memory monitoring and type checking.
        """
        import sys
        
        # Create execution environment
        safe_globals = {
            'pd': pd,
            'np': np,
            'df': df.copy(),
            '__builtins__': {},
        }
        
        try:
            # Execute code
            exec(code, safe_globals)
            result_df = safe_globals['df']
            
            # CRITICAL: Check if result is actually a DataFrame
            if not isinstance(result_df, pd.DataFrame):
                raise ValueError(
                    f"Operation did not return a DataFrame. Got {type(result_df).__name__} instead. "
                    f"For visualizations, please use the Visualization Panel below."
                )
            
            # Check for empty DataFrame
            if len(result_df) == 0:
                raise ValueError("Operation resulted in an empty dataset. Try a different filter.")
            
            # Memory check
            initial_memory = df.memory_usage(deep=True).sum()
            final_memory = result_df.memory_usage(deep=True).sum()
            memory_change = final_memory - initial_memory
            
            # If result is too large, sample it
            if final_memory > 500 * 1024 * 1024:  # 500MB
                print(f"⚠️ Result too large ({final_memory / 1024 / 1024:.1f}MB), sampling...")
                result_df = result_df.sample(n=min(100000, len(result_df)))
            
            metadata = {
                'rows_before': int(len(df)),
                'rows_after': int(len(result_df)),
                'rows_changed': int(len(df) - len(result_df)),
                'columns_before': int(len(df.columns)),
                'columns_after': int(len(result_df.columns)),
                'columns_changed': list(set(result_df.columns) - set(df.columns)),
                'memory_before_mb': round(initial_memory / 1024 / 1024, 2),
                'memory_after_mb': round(final_memory / 1024 / 1024, 2),
                'memory_change_mb': round(memory_change / 1024 / 1024, 2),
            }
            
            return result_df, metadata
            
        except Exception as e:
            raise ValueError(f"Execution error: {str(e)}")
    
    @staticmethod
    def dataframe_to_json(df: pd.DataFrame, max_rows: int = None) -> str:
        """
        Convert dataframe to JSON string with proper type handling.
        """
        if max_rows and len(df) > max_rows:
            df = df.head(max_rows)
        
        # Convert using the helper method
        records = DataProcessor.dataframe_to_dict(df, max_rows=None)
        return json.dumps(records)
    
    @staticmethod
    def json_to_dataframe(json_str: str) -> pd.DataFrame:
        """
        Convert JSON string back to dataframe.
        """
        try:
            records = json.loads(json_str)
            return pd.DataFrame(records)
        except Exception as e:
            raise ValueError(f"Failed to parse stored data: {str(e)}")
    
    @staticmethod
    def get_dataframe_info(df: pd.DataFrame) -> Dict[str, Any]:
        """
        Get metadata with proper type conversion.
        """
        sample_size = min(5, len(df))
        
        # Convert dtypes to dict with string values
        dtypes_dict = {col: str(dtype) for col, dtype in df.dtypes.items()}
        
        # Get missing values and convert to Python int
        missing_values = {col: int(count) for col, count in df.isnull().sum().items()}
        
        return {
            'columns': list(df.columns),
            'shape': (int(df.shape[0]), int(df.shape[1])),
            'dtypes': dtypes_dict,
            'sample_data': DataProcessor.dataframe_to_dict(df.head(sample_size)),
            'missing_values': missing_values,
            'memory_usage_mb': float(df.memory_usage(deep=True).sum() / 1024 / 1024),
        }
    
    @staticmethod
    def create_visualization(df: pd.DataFrame, chart_config: dict) -> str:
        """
        Generate chart with memory limits.
        """
        if len(df) > 10000:
            df_plot = df.sample(n=10000)
        else:
            df_plot = df
        
        plt.figure(figsize=(10, 6))
        
        chart_type = chart_config.get('type', 'scatter')
        x_col = chart_config.get('x')
        y_col = chart_config.get('y')
        title = chart_config.get('title', 'Data Visualization')
        
        try:
            if chart_type == 'scatter':
                plt.scatter(df_plot[x_col], df_plot[y_col], alpha=0.6)
                plt.xlabel(x_col)
                plt.ylabel(y_col)
                
            elif chart_type == 'line':
                plt.plot(df_plot[x_col], df_plot[y_col])
                plt.xlabel(x_col)
                plt.ylabel(y_col)
                
            elif chart_type == 'bar':
                data_agg = df_plot.groupby(x_col)[y_col].mean().head(50)
                data_agg.plot(kind='bar')
                plt.xlabel(x_col)
                plt.ylabel(f'Average {y_col}')
                
            elif chart_type == 'histogram':
                plt.hist(df_plot[x_col].dropna(), bins=30, edgecolor='black')
                plt.xlabel(x_col)
                plt.ylabel('Frequency')
            
            plt.title(title)
            plt.tight_layout()
            
            buffer = io.BytesIO()
            plt.savefig(buffer, format='png', dpi=100, bbox_inches='tight')
            buffer.seek(0)
            
            image_base64 = base64.b64encode(buffer.read()).decode()
            
            plt.close()
            
            return image_base64
            
        except Exception as e:
            plt.close()
            raise ValueError(f"Visualization failed: {str(e)}")