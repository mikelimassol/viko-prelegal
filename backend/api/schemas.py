"""Pydantic request and response schemas for the HTTP API."""

from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Liveness report for the API process."""

    status: Literal["ok"]
