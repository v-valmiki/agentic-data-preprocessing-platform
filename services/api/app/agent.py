import json
from typing import Any

import httpx

from app.config import Settings

SAFE_OPERATION_TYPES = {
    "select", "rename", "cast", "drop_nulls", "fill_nulls", "deduplicate", "sort", "filter", "derive", "aggregate"
}


class ProposalError(RuntimeError):
    pass


class PlanAgent:
    """Uses a user-authorized provider only to propose typed plan JSON, never executable code."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def propose(self, provider_key: str, dataset: dict[str, Any], instruction: str) -> dict[str, Any]:
        system_prompt = """You are a data-preprocessing planner. Return strict JSON only. Never return Python, SQL, shell commands, formulas, or code. The runtime supports only these operation types: select, rename, cast, drop_nulls, fill_nulls, deduplicate, sort, filter, derive, aggregate. If the request is ambiguous, destructive, or depends on unknown column names, return {\"kind\":\"clarification\",\"questions\":[{\"id\":\"...\",\"question\":\"...\",\"options\":[\"...\"]}]}. Otherwise return {\"kind\":\"plan\",\"summary\":\"...\",\"plan\":{\"name\":\"...\",\"summary\":\"...\",\"operations\":[...]}}. Do not assume raw data values you were not given."""
        user_prompt = json.dumps({"dataset": dataset, "instruction": instruction})
        payload = {
            "model": self._settings.default_model,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
        }
        headers = {"Authorization": f"Bearer {provider_key}", "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(self._settings.openrouter_api_url, headers=headers, json=payload)
        if response.is_error:
            raise ProposalError("The selected model could not create a plan.")
        try:
            content = response.json()["choices"][0]["message"]["content"]
            proposal = json.loads(content)
        except (IndexError, KeyError, TypeError, json.JSONDecodeError) as error:
            raise ProposalError("The selected model returned an invalid plan response.") from error
        self._validate(proposal)
        return proposal

    def _validate(self, proposal: dict[str, Any]) -> None:
        if proposal.get("kind") == "clarification":
            questions = proposal.get("questions")
            if not isinstance(questions, list) or not questions:
                raise ProposalError("The model returned an incomplete clarification request.")
            return
        if proposal.get("kind") != "plan":
            raise ProposalError("The model returned an unsupported proposal type.")
        plan = proposal.get("plan")
        if not isinstance(plan, dict) or not isinstance(plan.get("operations"), list) or not plan["operations"]:
            raise ProposalError("The model returned an incomplete transformation plan.")
        for operation in plan["operations"]:
            if not isinstance(operation, dict) or operation.get("type") not in SAFE_OPERATION_TYPES:
                raise ProposalError("The model proposed an unsupported transformation.")
            if "code" in operation or "expression" in operation:
                raise ProposalError("Executable transformations are not accepted.")
