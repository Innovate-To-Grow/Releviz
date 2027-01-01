from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event


class InvitationApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("organizer@example.com", "Org", "Owner")
        self.participant = create_member("participant@example.com", "Part", "Person")
        self.event = Event.objects.create(
            code="EVT123",
            name="Planning",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            response_deadline=timezone.now() + timedelta(hours=24),
            status=Event.Status.ACTIVE,
            access_mode="open_link",
        )

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def invitation_url(self):
        return f"/events/invitations?code={self.event.code}"

    def reminder_url(self):
        return f"/events/reminders?code={self.event.code}"
