import uuid
from concurrent.futures import ThreadPoolExecutor
from unittest import skipUnless

from django.db import connection, connections
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.tests.temporary_access_managed.fixtures import (
    ORGANIZER_EMAIL,
    OrganizerManagedParticipantCase,
)


class LimitsTests(OrganizerManagedParticipantCase):
    def test_managed_people_respect_the_participant_limit_and_event_locks(self):
        with override_settings(EVENT_MAX_PARTICIPANTS=1):
            self.assertEqual(self.add_managed("Grandma Ruth").status_code, 201)
            capped = self.add_managed("Uncle Bob")
            self.assertEqual(capped.status_code, 409, capped.data)
            self.assertEqual(capped.data["error"], "An event can have at most 1 participants.")
            self.assertNotIn("errorCode", capped.data)
            self.assertEqual(self.add_managed("Grandma Ruth").status_code, 200)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)

        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])
        closed = self.add_managed("Uncle Bob")
        self.assertEqual(closed.status_code, 409, closed.data)
        self.assertEqual(closed.data["error"], "Responses cannot change while the event is closed.")
        self.event.status = Event.Status.ACTIVE
        self.event.save(update_fields=["status", "updated_at"])

        outsider = create_member("outsider@example.com", "Other", "Person")
        outsider_client = APIClient()
        outsider_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(outsider)}")
        forbidden = outsider_client.post(
            f"/events/participants/managed?code={self.event.code}",
            {
                "name": "Uncle Bob",
                "email": "outsider@example.com",
                "idempotencyKey": str(uuid.uuid4()),
                "organizerManaged": True,
            },
            format="json",
        )
        self.assertEqual(forbidden.status_code, 403, forbidden.data)
        self.assertEqual(
            forbidden.data["error"],
            "Only the organizer can create managed participants.",
        )
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)


@skipUnless(connection.vendor == "postgresql", "PostgreSQL row-lock behavior")
class OrganizerManagedDoubleSubmitTests(TransactionTestCase):
    def setUp(self):
        super().setUp()
        self.organizer = create_member(ORGANIZER_EMAIL, "Event", "Owner")
        self.event = Event.objects.create(
            code="MANAGED2",
            name="Family planning",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )

    def test_the_same_key_submitted_twice_at_once_records_one_receipt(self):
        key = str(uuid.uuid4())

        def submit():
            client = APIClient()
            client.force_authenticate(user=self.organizer)
            try:
                return client.post(
                    f"/events/participants/managed?code={self.event.code}",
                    {
                        "name": "Grandma Ruth",
                        "email": ORGANIZER_EMAIL,
                        "idempotencyKey": key,
                        "organizerManaged": True,
                    },
                    format="json",
                )
            finally:
                connections["default"].close()

        with ThreadPoolExecutor(max_workers=2) as executor:
            responses = list(executor.map(lambda _: submit(), range(2)))

        self.assertEqual(sorted(response.status_code for response in responses), [200, 201])
        self.assertEqual(
            {response.data["participant"]["id"] for response in responses},
            {str(Participant.objects.get(event=self.event).member_id)},
        )
        self.assertEqual(
            [response.data["idempotent"] for response in responses if response.status_code == 200],
            [True],
        )
        self.assertEqual(EmailDeliveryRequest.objects.filter(event=self.event).count(), 1)
        self.assertEqual(EventInvitation.objects.filter(event=self.event).count(), 0)
