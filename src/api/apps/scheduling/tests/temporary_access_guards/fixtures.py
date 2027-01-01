import hashlib
from datetime import timedelta

from django.conf import settings
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, EventInvitation, Participant, TemporaryEventSession


class TemporaryAccessEdgeFixture(TestCase):
    def setUp(self):
        self.organizer = create_member("edge-owner@example.com", "Edge", "Owner")
        self.temporary = create_member(
            "edge-temp@example.com",
            "Temp",
            "Member",
            access_level="temporary",
            contact_verified=False,
        )
        self.temporary.set_unusable_password()
        self.temporary.save(update_fields=["password"])
        self.event = Event.objects.create(
            code="TEDGE123",
            name="Temporary access edge cases",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            participant_view_permission="own_only",
        )
        self.participant = Participant.objects.create(
            event=self.event,
            member=self.temporary,
            participant_name="Temporary Person",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        self.invitation = EventInvitation.objects.create(
            event=self.event,
            member=self.temporary,
            email="edge-temp@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
            last_sent_at=timezone.now(),
        )
        self.secret = "temporary-edge-secret"
        self.session = TemporaryEventSession.objects.create(
            member=self.temporary,
            participant=self.participant,
            invitation=self.invitation,
            secret_hash=hashlib.sha256(self.secret.encode()).hexdigest(),
            expires_at=timezone.now() + timedelta(days=7),
        )

    def session_cookie(self):
        return f"{self.session.pk}.{self.secret}"

    def temp_client(self):
        client = APIClient()
        client.cookies[settings.TEMP_EVENT_COOKIE_NAME] = self.session_cookie()
        return client

    def organizer_client(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(self.organizer)}")
        return client
