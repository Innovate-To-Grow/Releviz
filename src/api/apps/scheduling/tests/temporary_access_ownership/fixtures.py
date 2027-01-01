"""Who may enter a participant's response: the organizer until the person claims it."""

import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, Participant

OWNED_CODE = "organizer_edit_participant_owned"


OWNED_MESSAGE = (
    "This participant now manages their own response, so the organizer can no longer change it."
)


def client_for(member):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")
    return client


class ResponseOwnershipCase(TestCase):
    def setUp(self):
        self.organizer = create_member("owner@example.com", "Event", "Owner")
        self.full_member = create_member("full@example.com", "Full", "Member")
        self.organizer_client = client_for(self.organizer)
        self.full_client = client_for(self.full_member)
        self.event = self.create_event("OWNED001")

    def create_event(self, code, **fields):
        return Event.objects.create(
            code=code,
            name="Ownership planning",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            **fields,
        )

    def add_only(self, email="full@example.com", *, event=None, name="Organizer label"):
        return self.organizer_client.post(
            f"/events/participants/managed?code={(event or self.event).code}",
            {
                "name": name,
                "email": email,
                "idempotencyKey": str(uuid.uuid4()),
                "sendInvitation": False,
            },
            format="json",
        )

    def fresh_full_account(self, label):
        member = create_member(f"{label}@example.com", label.title(), "Person")
        added = self.add_only(f"{label}@example.com", name=label.title())
        self.assertEqual(added.status_code, 201, added.data)
        self.assertTrue(added.data["participant"]["canOrganizerEditAvailability"])
        return member

    def put(self, client, member, body, *, event=None):
        return client.put(
            (
                f"/events/participants/update?code={(event or self.event).code}"
                f"&participantId={member.pk}"
            ),
            body,
            format="json",
        )

    def row(self, member, *, event=None):
        return Participant.objects.get(event=event or self.event, member=member)

    def version(self, member, *, event=None):
        return self.row(member, event=event).version

    def roster_row(self, member, *, event=None, query=""):
        response = self.organizer_client.get(
            f"/events/roster?code={(event or self.event).code}{query}"
        )
        self.assertEqual(response.status_code, 200, response.data)
        rows = [
            item for item in response.data["participants"] if item["memberId"] == str(member.pk)
        ]
        return rows[0] if rows else None

    def organizer_write(self, member, availability=(0, 1), *, submitted=0, event=None):
        return self.put(
            self.organizer_client,
            member,
            {
                "name": "Organizer label",
                "availabilityInperson": list(availability),
                "submitted": submitted,
                "expectedVersion": self.version(member, event=event),
            },
            event=event,
        )

    def assert_owned_denial(self, response):
        self.assertEqual(response.status_code, 403, response.data)
        self.assertEqual(response.data["errorCode"], OWNED_CODE)
        self.assertEqual(response.data["error"], OWNED_MESSAGE)
        self.assertIs(response.data["participant"]["canOrganizerEditAvailability"], False)
        self.assertIn("no-store", response["Cache-Control"])
