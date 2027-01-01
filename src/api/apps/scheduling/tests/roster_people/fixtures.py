"""Organizer corrections to single roster entries, their own row, and group inclusion."""

import uuid
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import (
    Event,
    EventInvitation,
    Participant,
    TemporaryEventSession,
    UserEvent,
)

ORGANIZER_EMAIL = "organizer@example.com"


class RosterPeopleTestCase(TestCase):
    def setUp(self):
        self.organizer = create_member(ORGANIZER_EMAIL, "Olive", "Organizer")
        self.client = APIClient()
        self.authenticate(self.organizer)
        self.event = Event.objects.create(
            code="PEOPLE01",
            name="Capstone",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="invite_only",
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        UserEvent.objects.create(member=self.organizer, event=self.event, role="organizer")

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def add_person(self, name, email="", *, managed=False, send=False):
        response = self.client.post(
            f"/events/participants/managed?code={self.event.code}",
            {
                "name": name,
                "email": email,
                "organizerManaged": managed,
                "sendInvitation": send,
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertIn(response.status_code, (200, 201), response.data)
        return Participant.objects.get(
            event=self.event, member_id=response.data["participant"]["id"]
        )

    def roster(self):
        response = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def row(self, participant):
        return next(
            item for item in self.roster()["participants"] if item["id"] == str(participant.pk)
        )

    def patch(self, participant, payload, *, code=None):
        participant.refresh_from_db()
        return self.client.patch(
            f"/events/roster/{participant.pk}?code={code or self.event.code}",
            {"expectedVersion": participant.version, **payload},
            format="json",
        )

    def delete(self, participant_id, *, code=None):
        return self.client.delete(f"/events/roster/{participant_id}?code={code or self.event.code}")

    def session_for(self, participant):
        invitation = EventInvitation.objects.get(event=self.event, member=participant.member)
        return TemporaryEventSession.objects.create(
            member=participant.member,
            participant=participant,
            invitation=invitation,
            secret_hash=uuid.uuid4().hex * 2,
            expires_at=timezone.now() + timedelta(days=1),
        )

    def invitation_jobs(self, participant):
        return EmailDeliveryJob.objects.filter(
            invitation__event=self.event, invitation__member=participant.member
        )
