import uuid

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, RosterImportBatch, UserEvent


class RosterImportDatabaseEdgeCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("roster-edge-owner@example.com", "Roster", "Owner")
        self.outsider = create_member("roster-edge-outsider@example.com", "Outside", "User")
        self.event = Event.objects.create(
            code="ROSTEDGE",
            name="Roster edge cases",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            slot_minutes=30,
        )
        UserEvent.objects.create(member=self.organizer, event=self.event, role="organizer")
        self.authenticate(self.organizer)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def preview(self, content="name,email\nAda,ada-edge@example.com"):
        response = self.client.post(
            f"/events/roster-imports?code={self.event.code}",
            {"sourceType": "paste", "pastedText": content},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return RosterImportBatch.objects.get(pk=response.data["import"]["id"])

    def commit(self, batch, **overrides):
        payload = {"mode": "merge", "idempotencyKey": str(uuid.uuid4()), **overrides}
        return self.client.post(
            f"/events/roster-imports/{batch.pk}/commit?code={self.event.code}",
            payload,
            format="json",
        )
