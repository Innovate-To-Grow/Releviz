import uuid

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, UserEvent


class RosterImportApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("owner@example.com", "Event", "Owner")
        self.outsider = create_member("outsider@example.com", "Other", "Person")
        self.event = Event.objects.create(
            code="ROSTER01",
            name="Large event",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        UserEvent.objects.create(member=self.organizer, event=self.event, role="organizer")
        self.authenticate(self.organizer)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def paste(self, content, *, event=None):
        event = event or self.event
        return self.client.post(
            f"/events/roster-imports?code={event.code}",
            {"sourceType": "paste", "pastedText": content},
            format="json",
        )

    def commit(
        self,
        import_id,
        *,
        mode="merge",
        key=None,
        confirmation=None,
        event=None,
        send_invitations=None,
    ):
        event = event or self.event
        payload = {
            "mode": mode,
            "idempotencyKey": str(key or uuid.uuid4()),
        }
        if confirmation is not None:
            payload["confirmationCode"] = confirmation
        if send_invitations is not None:
            payload["sendInvitations"] = send_invitations
        return self.client.post(
            f"/events/roster-imports/{import_id}/commit?code={event.code}",
            payload,
            format="json",
        )

    def preview_rows(self, import_id):
        rows = self.client.get(f"/events/roster-imports/{import_id}/rows?code={self.event.code}")
        self.assertEqual(rows.status_code, 200, rows.data)
        return {row["name"]: row for row in rows.data["rows"]}
