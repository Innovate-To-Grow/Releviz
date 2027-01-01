import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.tests.finalization_meetings.fixtures import stored


class FinalizationApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("final-api-organizer@example.com", "Org", "Owner")
        self.participant = create_member("final-api-participant@example.com", "Pat", "Person")
        self.other = create_member("final-api-other@example.com", "Other", "Person")
        self.event = Event.objects.create(
            code="FINALAPI",
            name="Final API",
            organizer=self.organizer,
            mode="mixed",
            location="Main Room",
            timezone="UTC",
            start_minutes=9 * 60,
            end_minutes=12 * 60,
            slot_minutes=30,
            meeting_duration_minutes=120,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
            status=Event.Status.ACTIVE,
            opened_at=timezone.now(),
        )
        self.participant_record = Participant.objects.create(
            event=self.event,
            member=self.participant,
            participant_name=self.participant.display_name(),
            availability_inperson=stored([1, 1, 1, 1, 0, 0]),
            availability_virtual=stored([1, 1, 0.5, 0.5, 0, 0]),
            submitted=True,
        )
        EventInvitation.objects.create(
            event=self.event,
            email=self.participant.email,
            member=self.participant,
            invited_by=self.organizer,
            status=EventInvitation.Status.SUBMITTED,
            first_sent_at=timezone.now(),
        )
        self.payload = {
            "startsAt": "2026-07-20T09:00:00+00:00",
            "endsAt": "2026-07-20T11:00:00+00:00",
            "channel": "inperson",
            "location": "Main Room",
        }

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def confirm(self, **changes):
        payload = {
            **self.payload,
            "expectedVersion": self.event.version,
            "idempotencyKey": str(uuid.uuid4()),
            **changes,
        }
        return self.client.put(
            f"/events/finalization?code={self.event.code}",
            payload,
            format="json",
        )
