import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, EventInvitation


class TemporaryParticipantAccessCase(TestCase):
    def setUp(self):
        self.organizer = create_member("organizer@example.com", "Event", "Owner")
        self.full_member = create_member("full@example.com", "Full", "Member")
        self.organizer_client = APIClient()
        self.organizer_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(self.organizer)}")
        self.event = Event.objects.create(
            code="TEMP123",
            name="Shared planning",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            participant_view_permission="realtime",
        )

    def create_managed(
        self,
        *,
        name="Managed Person",
        email="managed@example.com",
        key=None,
        send_invitation=None,
    ):
        payload = {"name": name, "email": email, "idempotencyKey": str(key or uuid.uuid4())}
        if send_invitation is not None:
            payload["sendInvitation"] = send_invitation
        return self.organizer_client.post(
            f"/events/participants/managed?code={self.event.code}",
            payload,
            format="json",
        )

    def send_invitation(self, email="managed@example.com"):
        return self.organizer_client.post(
            f"/events/invitations?code={self.event.code}",
            {
                "emails": [email],
                "message": "Please add your time.",
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )

    def open_temp_session(self):
        invitation = EventInvitation.objects.get(
            event=self.event,
            email="managed@example.com",
        )
        client = APIClient()
        opened = client.post(
            "/events/temp-access/open",
            {
                "code": self.event.code,
                "invitationToken": str(invitation.access_token),
            },
            format="json",
        )
        self.assertEqual(opened.status_code, 200, opened.data)
        return client, opened
