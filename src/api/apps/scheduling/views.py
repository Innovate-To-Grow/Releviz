"""Public scheduling views used by the URL configuration."""

from .endpoints.common.health import health_live, health_ready
from .endpoints.delivery.requests import DeliveryRequestView, DeliveryRetryPreviewView
from .endpoints.events import (
    DashboardEventsView,
    EventActivityView,
    EventDuplicateView,
    EventLifecyclePreviewView,
    EventLifecycleView,
    EventResultsView,
    EventStreamView,
    EventsView,
)
from .endpoints.finalization import (
    EventFinalCalendarView,
    EventFinalizationPreviewView,
    EventFinalizationView,
)
from .endpoints.invitations import EventInvitationOpenView, EventInvitationsView, EventRemindersView
from .endpoints.participants import (
    ManagedParticipantView,
    ParticipantsView,
    ParticipantUnhideView,
    ParticipantUpdateView,
    WeightsView,
)
from .endpoints.roster import (
    RosterBulkView,
    RosterGroupIncludeOnlyView,
    RosterGroupsView,
    RosterGroupView,
    RosterImportCollectionView,
    RosterImportCommitView,
    RosterImportDetailView,
    RosterImportRowsView,
    RosterInvitationsView,
    RosterParticipantScheduleView,
    RosterParticipantView,
    RosterView,
)
from .endpoints.temporary_access import (
    TemporaryAccessLogoutView,
    TemporaryAccessOpenView,
    TemporaryAccessParticipantView,
    TemporaryAccessSessionView,
    TemporaryAccessUpgradeRegistrationView,
)

__all__ = [
    # Health
    "health_live",
    "health_ready",
    # Events
    "DashboardEventsView",
    "EventActivityView",
    "EventDuplicateView",
    "EventLifecyclePreviewView",
    "EventLifecycleView",
    "EventResultsView",
    "EventStreamView",
    "EventsView",
    # Participants
    "ManagedParticipantView",
    "ParticipantUnhideView",
    "ParticipantUpdateView",
    "ParticipantsView",
    "WeightsView",
    # Invitations
    "EventInvitationOpenView",
    "EventInvitationsView",
    "EventRemindersView",
    # Finalization
    "EventFinalCalendarView",
    "EventFinalizationPreviewView",
    "EventFinalizationView",
    # Roster
    "RosterBulkView",
    "RosterGroupIncludeOnlyView",
    "RosterGroupView",
    "RosterGroupsView",
    "RosterImportCollectionView",
    "RosterImportCommitView",
    "RosterImportDetailView",
    "RosterImportRowsView",
    "RosterInvitationsView",
    "RosterParticipantScheduleView",
    "RosterParticipantView",
    "RosterView",
    # Temporary access
    "TemporaryAccessLogoutView",
    "TemporaryAccessOpenView",
    "TemporaryAccessParticipantView",
    "TemporaryAccessSessionView",
    "TemporaryAccessUpgradeRegistrationView",
    # Operations
    "DeliveryRequestView",
    "DeliveryRetryPreviewView",
]
