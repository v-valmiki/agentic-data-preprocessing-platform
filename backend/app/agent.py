import json
import os
import re
from typing import List, Optional

import numpy as np
from dotenv import load_dotenv
from openai import OpenAI, OpenAIError
from pydantic import BaseModel, Field

load_dotenv()


class DataOperation(BaseModel):
    """Structured output from the LLM."""

    intent: str = Field(description="Type: filter, transform, aggregate, visualize, analyze, or error")
    code: str = Field(description="Python pandas code that uses and reassigns df")
    description: str = Field(description="Human-readable description of the operation")
    columns_affected: List[str] = Field(default_factory=list)
    safety_check: bool = True
    reasoning: Optional[str] = ""


class DataPreprocessingAgent:
    """Converts natural language requests into constrained pandas operations."""

    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

    def parse_command(
        self,
        command: str,
        df_info: dict,
        api_key: Optional[str] = None,
    ) -> DataOperation:
        active_api_key = api_key or os.getenv("OPENAI_API_KEY")
        if not active_api_key:
            raise ValueError("OpenAI API key is required")

        sample_str = "\n".join([str(row) for row in df_info["sample_data"][:3]])
        prompt = f"""
You are an expert data scientist who converts natural language into safe pandas code.

Return only valid JSON matching this shape:
{{
  "intent": "filter | transform | aggregate | visualize | analyze | error",
  "code": "pandas code",
  "description": "brief description",
  "columns_affected": ["column names"],
  "safety_check": true,
  "reasoning": "brief reasoning"
}}

Rules:
1. Always use the existing dataframe variable named df.
2. The final result must be a pandas DataFrame assigned to df.
3. Use only pandas, numpy, and Python literals/control flow. Do not import anything.
4. Do not use exec, eval, open, input, __import__, filesystem, network, OS, or subprocess APIs.
5. For charts, plots, graphs, or visualizations, return intent "visualize" and code "# Use Visualization Panel for charts".
6. For summary statistics, use dataframe results such as df = df.describe().reset_index().
7. Handle columns with spaces using df["column name"] syntax.

Dataset:
- Columns: {", ".join(df_info["columns"])}
- Data types: {df_info.get("dtypes", {})}
- Shape: {df_info["shape"][0]} rows x {df_info["shape"][1]} columns
- Sample rows:
{sample_str}

User command: {command}
"""

        try:
            client = OpenAI(api_key=active_api_key)
            response = client.chat.completions.create(
                model=self.model,
                temperature=0,
                response_format={"type": "json_object"},
                messages=[
                    {"role": "system", "content": "You write safe, minimal pandas transformations."},
                    {"role": "user", "content": prompt},
                ],
            )
            content = response.choices[0].message.content or "{}"
            operation = DataOperation(**json.loads(content))
        except (OpenAIError, json.JSONDecodeError, TypeError, ValueError) as exc:
            raise ValueError(f"Failed to parse command: {exc}") from exc

        is_valid, reason = self.validate_code(operation.code, df_info["columns"])
        if not is_valid and operation.intent != "visualize":
            fixed_code = self.fix_common_issues(operation.code)
            is_valid, reason = self.validate_code(fixed_code, df_info["columns"])
            if is_valid:
                operation.code = fixed_code
            else:
                operation.safety_check = False
                operation.reasoning = f"Validation failed: {reason}"

        return self._sanitize_operation(operation)

    def _sanitize_operation(self, op: DataOperation) -> DataOperation:
        def convert(obj):
            if isinstance(obj, np.generic):
                return obj.item()
            if isinstance(obj, np.ndarray):
                return obj.tolist()
            if isinstance(obj, list):
                return [convert(x) for x in obj]
            if isinstance(obj, dict):
                return {k: convert(v) for k, v in obj.items()}
            return obj

        op_dict = convert(op.dict())
        return DataOperation(**op_dict)

    def validate_code(self, code: str, valid_columns: List[str]) -> tuple[bool, str]:
        if not code or code.strip().startswith("# Use Visualization Panel"):
            return False, "Visualization requests should use the Visualization Panel"

        dangerous_patterns = [
            (r"\bimport\b", "Imports are not allowed"),
            (r"\bexec\s*\(", "exec() is not allowed"),
            (r"\beval\s*\(", "eval() is not allowed"),
            (r"\bopen\s*\(", "File operations are not allowed"),
            (r"\binput\s*\(", "User input is not allowed"),
            (r"\b__import__\b", "__import__ is not allowed"),
            (r"\bos\.", "OS operations are not allowed"),
            (r"\bsys\.", "System operations are not allowed"),
            (r"\bsubprocess\b", "Subprocess is not allowed"),
            (r"\bsocket\b", "Network operations are not allowed"),
            (r"\brequests\b", "Network operations are not allowed"),
        ]

        for pattern, message in dangerous_patterns:
            if re.search(pattern, code):
                return False, message

        if not re.search(r"\bdf\b", code):
            return False, "Code must operate on dataframe variable 'df'"

        has_assignment = (
            re.search(r"\bdf\s*=", code)
            or re.search(r"\bdf\[.+\]\s*=", code)
            or re.search(r"inplace\s*=\s*True", code)
        )
        if not has_assignment:
            return False, "Code must assign the result back to df"

        return True, "Code passes safety checks"

    def fix_common_issues(self, code: str) -> str:
        fixed = code.strip()
        if fixed.startswith("df.") and not fixed.startswith("df =") and "inplace=True" not in fixed:
            fixed = f"df = {fixed}"
        return fixed
