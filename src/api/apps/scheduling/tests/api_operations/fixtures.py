import uuid

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, UserEvent


class ScaleOperationApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("scale-owner@example.com", "Scale", "Owner")
        self.event = Event.objects.create(
            code="SCALEOPS",
            name="Scale operations",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="invite_only",
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            slot_minutes=30,
            meeting_duration_minutes=30,
            days=[1],
            timezone="UTC",
        )
        UserEvent.objects.create(
            member=self.organizer,
            event=self.event,
            role="organizer",
        )
        self.authenticate(self.organizer)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def import_roster(self, rows: list[tuple[str, str]]):
        content = "name,email\n" + "\n".join(f"{name},{email}" for name, email in rows)
        preview = self.client.post(
            f"/events/roster-imports?code={self.event.code}",
            {"sourceType": "paste", "pastedText": content},
            format="json",
        )
        self.assertEqual(preview.status_code, 201, preview.data)
        committed = self.client.post(
            f"/events/roster-imports/{preview.data['import']['id']}/commit?code={self.event.code}",
            {"mode": "merge", "idempotencyKey": str(uuid.uuid4())},
            format="json",
        )
        self.assertEqual(committed.status_code, 201, committed.data)
        self.event.refresh_from_db()
        return committed
