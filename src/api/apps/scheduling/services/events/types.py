"""Result objects returned by event write operations."""

from dataclasses import dataclass

from apps.scheduling.models import Event


@dataclass(frozen=True)
class EventUpdateResult:
    event: Event
    responses_reset: int
    idempotent: bool


@dataclass(frozen=True)
class EventDuplicateResult:
    event: Event
    idempotent: bool


@dataclass(frozen=True)
class EventDeleteResult:
    code: str
    idempotent: bool


class EventManagementError(ValueError):
    def __init__(self, message, *, status_code=400, event=None, extra=None):
        super().__init__(message)
        self.status_code = status_code
        self.event = event
        self.extra = extra or {}
