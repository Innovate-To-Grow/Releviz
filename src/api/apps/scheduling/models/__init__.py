"""Scheduling app models export.

Aggregates every model so callers can keep importing from
``apps.scheduling.models``.
"""

from .event_records import EventDeletionRecord, EventDuplicationRequest
from .events import Event, default_weekdays
from .finalization import FinalizationRequest, FinalMeeting
from .invitations import EventInvitation, TemporaryEventSession
from .participants import Participant, ParticipantGroup, UserEvent, Weight
from .results import EventResultInvalidation, EventResultSnapshot, ScheduleEditRecord
from .roster import RosterBulkUpdateReceipt, RosterImportBatch, RosterImportReceipt, RosterImportRow

__all__ = [
    # Events
    "Event",
    "EventDeletionRecord",
    "EventDuplicationRequest",
    "default_weekdays",
    # Finalization
    "FinalMeeting",
    "FinalizationRequest",
    # Participants
    "EventInvitation",
    "Participant",
    "ParticipantGroup",
    "UserEvent",
    "Weight",
    # Results
    "EventResultInvalidation",
    "EventResultSnapshot",
    "ScheduleEditRecord",
    # Roster imports
    "RosterBulkUpdateReceipt",
    "RosterImportBatch",
    "RosterImportReceipt",
    "RosterImportRow",
    # Temporary access
    "TemporaryEventSession",
]
