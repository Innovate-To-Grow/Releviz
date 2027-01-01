from types import SimpleNamespace

from apps.scheduling.endpoints.common.responses import organizer_response_write_error
from apps.scheduling.models import Event
from apps.scheduling.permissions import can_access_event, can_join_event, verified_invitation_emails
from apps.scheduling.services.events import EventManagementError, parse_event_configuration
from apps.scheduling.services.slots import SlotConfigurationError, validate_minute_configuration
from apps.scheduling.tests.api_delivery.scenarios import ScaleOperationEdgeCase


class ConfigurationTests(ScaleOperationEdgeCase):
    def test_scaled_event_configuration_validation_boundaries(self):
        base = {
            "name": "Configuration",
            "startTime": "09:00",
            "endTime": "10:00",
            "slotMinutes": 30,
            "days": [1],
        }
        cases = [
            ({"accessMode": "private"}, "accessMode"),
            ({"meetingDurationMinutes": True}, "must be an integer"),
            ({"meetingDurationMinutes": "bad"}, "must be an integer"),
            ({"meetingDurationMinutes": 14}, "between 15 and 480"),
            ({"meetingDurationMinutes": 500}, "between 15 and 480"),
            ({"meetingDurationMinutes": 45}, "multiple of slotMinutes"),
            ({"meetingDurationMinutes": 90}, "does not fit"),
        ]
        for extra, message in cases:
            with (
                self.subTest(extra=extra),
                self.assertRaisesMessage(EventManagementError, message),
            ):
                parse_event_configuration({**base, **extra})

        invalid_slot_event = Event(start_minutes=0, end_minutes=60, slot_minutes=10)
        with self.assertRaisesMessage(SlotConfigurationError, "15 or 30"):
            validate_minute_configuration(invalid_slot_event)

    def test_access_paths_and_organizer_edit_guards(self):
        self.assertTrue(can_access_event(self.event, self.invitee))
        self.assertTrue(can_join_event(self.event, self.invitee))
        self.event.access_mode = "open_link"
        self.assertTrue(can_access_event(self.event, self.outsider))
        self.assertTrue(can_join_event(self.event, self.outsider))

        original_email = self.invitee.email
        self.invitee.email = ""
        self.assertEqual(verified_invitation_emails(self.invitee), {original_email})

        self.assertIn(
            "archived",
            organizer_response_write_error(SimpleNamespace(status=Event.Status.ARCHIVED)),
        )
        finalized = SimpleNamespace(
            status=Event.Status.ACTIVE,
            final_meeting=SimpleNamespace(active=True),
        )
        self.assertIn("Reopen", organizer_response_write_error(finalized))
