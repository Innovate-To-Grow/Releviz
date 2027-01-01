"""Confirming, notifying, and canceling the final meeting."""

from apps.scheduling.services.finalization.meetings import confirm_final_meeting
from apps.scheduling.services.meeting_delivery.cancellation import cancel_active_final_meeting
from apps.scheduling.services.meeting_delivery.jobs import (
    enqueue_final_cancellation_jobs,
    enqueue_final_confirmation_jobs,
    final_cancellation_parts,
    final_confirmation_parts,
)
from apps.scheduling.services.meeting_delivery.messages import (
    final_cancellation_body,
    final_cancellation_html_body,
    final_confirmation_body,
    final_confirmation_html_body,
)
from apps.scheduling.services.meeting_delivery.requests import (
    confirmation_jobs,
    final_cancellation_recipients,
    final_delivery_summary,
)

from .attendance import build_attendance_review, final_notification_recipients
from .errors import FinalizationError
from .slot_matching import normalize_final_time

__all__ = [
    "FinalizationError",
    "build_attendance_review",
    "cancel_active_final_meeting",
    "confirm_final_meeting",
    "confirmation_jobs",
    "enqueue_final_cancellation_jobs",
    "enqueue_final_confirmation_jobs",
    "final_cancellation_body",
    "final_cancellation_html_body",
    "final_cancellation_parts",
    "final_cancellation_recipients",
    "final_confirmation_body",
    "final_confirmation_html_body",
    "final_confirmation_parts",
    "final_delivery_summary",
    "final_notification_recipients",
    "normalize_final_time",
]
