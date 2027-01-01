import uuid
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event


def request_payload(emails, *, key=None, message=""):
    return {
        "emails": emails,
        "message": message,
        "idempotencyKey": str(key or uuid.uuid4()),
    }


class InvitationServiceCase(TestCase):
    def setUp(self):
        self.organizer = create_member("organizer@example.com", "Org", "Owner")
        self.participant = create_member("participant@example.com", "Part", "Person")
        self.event = Event.objects.create(
            code="ABC123",
            name="Plan; Comma, Back\\slash\nNew",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            response_deadline=timezone.now() + timedelta(hours=23),
            reminder_hours_before=24,
        )
