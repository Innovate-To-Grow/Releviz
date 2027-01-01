"""Event configuration, lifecycle, and write operations."""

from apps.scheduling.services.event_settings.configuration import parse_event_configuration
from apps.scheduling.services.event_settings.fields import (
    CONFIGURATION_FIELDS,
    GEOMETRY_FIELDS,
    RESULT_FIELDS,
)
from apps.scheduling.services.events.deletion import delete_event
from apps.scheduling.services.events.duplication import duplicate_event
from apps.scheduling.services.events.mutations import create_event
from apps.scheduling.services.events.types import EventManagementError
from apps.scheduling.services.events.update import update_event

from .codes import generate_event_code
from .lifecycle import (
    LEGAL_TRANSITIONS,
    LifecycleError,
    event_configuration_write_error,
    response_write_error,
    transition_error,
    transition_event,
)
from .types import EventDeleteResult, EventDuplicateResult, EventUpdateResult

__all__ = [
    "CONFIGURATION_FIELDS",
    "GEOMETRY_FIELDS",
    "LEGAL_TRANSITIONS",
    "RESULT_FIELDS",
    "EventDeleteResult",
    "EventDuplicateResult",
    "EventManagementError",
    "EventUpdateResult",
    "LifecycleError",
    "create_event",
    "delete_event",
    "duplicate_event",
    "event_configuration_write_error",
    "generate_event_code",
    "parse_event_configuration",
    "response_write_error",
    "transition_error",
    "transition_event",
    "update_event",
]
