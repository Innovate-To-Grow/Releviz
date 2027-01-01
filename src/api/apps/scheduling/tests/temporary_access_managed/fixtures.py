import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event

ORGANIZER_EMAIL = "organizer@example.com"


NOT_OWNED_MESSAGE = "Use one of your own verified email addresses for a person you manage."


OWN_EMAIL_MESSAGE = (
    "That is one of your own addresses. Use Add myself to add yourself as a participant, "
    'or check "No email of their own" to add a person you manage.'
)


class OrganizerManagedParticipantCase(TestCase):
    def setUp(self):
        self.organizer = create_member(ORGANIZER_EMAIL, "Event", "Owner")
        self.organizer_client = APIClient()
        self.organizer_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(self.organizer)}")
        self.event = Event.objects.create(
            code="MANAGED1",
            name="Family planning",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )

    def add_person(self, name, *, email=ORGANIZER_EMAIL, key=None, **fields):
        return self.organizer_client.post(
            f"/events/participants/managed?code={self.event.code}",
            {"name": name, "email": email, "idempotencyKey": str(key or uuid.uuid4()), **fields},
            format="json",
        )

    def add_managed(self, name, **fields):
        return self.add_person(name, organizerManaged=True, **fields)

    def invite(self, email):
        return self.organizer_client.post(
            f"/events/invitations?code={self.event.code}",
            {"emails": [email], "message": "", "idempotencyKey": str(uuid.uuid4())},
            format="json",
        )

    def roster_rows(self, query=""):
        response = self.organizer_client.get(f"/events/participants?code={self.event.code}{query}")
        self.assertEqual(response.status_code, 200, response.data)
        return response.data["participants"]

    def assert_managed_row(self, row, *, name, phone=""):
        self.assertEqual(row["name"], name)
        self.assertEqual(row["email"], ORGANIZER_EMAIL)
        self.assertEqual(row["phone"], phone)
        self.assertEqual(row["invitationStatus"], "not_sent")
        self.assertEqual(row["accountAccess"], "temporary")
        self.assertTrue(row["organizerManaged"])
        self.assertTrue(row["canOrganizerEditAvailability"])
