import uuid

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event
from apps.scheduling.services.invitations import create_or_reuse_managed_participant


class RosterInvitationApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("roster-owner@example.com", "Roster", "Owner")
        self.outsider = create_member("roster-outsider@example.com", "Other", "Person")
        self.event = Event.objects.create(
            code="SENDSEL1",
            name="Send to selected",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        self.authenticate(self.organizer)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def add_person(self, name, email, *, event=None):
        return create_or_reuse_managed_participant(
            event=event or self.event,
            organizer=self.organizer,
            name=name,
            email=email,
        )["participant"]

    def send_url(self, event=None):
        return f"/events/roster/invitations?code={(event or self.event).code}"

    def send(self, participant_ids, *, resend=None, key=None):
        payload = {
            "participantIds": participant_ids,
            "idempotencyKey": str(key or uuid.uuid4()),
        }
        if resend is not None:
            payload["resend"] = resend
        return self.client.post(self.send_url(), payload, format="json")

    def roster_statuses(self, query=""):
        response = self.client.get(f"/events/roster?code={self.event.code}{query}")
        self.assertEqual(response.status_code, 200, response.data)
        return {item["email"]: item["invitationStatus"] for item in response.data["participants"]}

    def participant_statuses(self):
        response = self.client.get(f"/events/participants?code={self.event.code}")
        self.assertEqual(response.status_code, 200, response.data)
        return {item["email"]: item["invitationStatus"] for item in response.data["participants"]}
