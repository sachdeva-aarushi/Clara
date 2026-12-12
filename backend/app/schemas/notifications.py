"""Pydantic schemas for persisted Clara notifications."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class NotificationItem(BaseModel):
    id: str
    category: Literal[
        "evaluation_inconsistency",
        "pending_interview_review",
        "jd_attention",
        "compensation_anomaly",
        "leadership_representation",
    ]
    severity: Literal["high", "medium", "low"]
    title: str
    description: str
    record_type: str
    record_id: str
    target_href: str
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationItem]
    total: int
    high_count: int
