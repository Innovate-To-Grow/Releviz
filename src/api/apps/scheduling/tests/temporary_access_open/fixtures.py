"""The private invitation link is the credential: opening it starts the session."""

import hashlib
from datetime import timedelta

from django.conf import settings
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import (
    Event,
    EventInvitation,
    Participant,
    TemporaryEventSession,
)

OPEN_URL = "/events/temp-access/open"
COOKIE = settings.TEMP_EVENT_COOKIE_NAME
INACTIVE_BODY = {
    "error": "This invitation link is not active.",
    "errorCode": "temp_invitation_inactive",
}


class LinkOpeningCase(TestCase):
    def setUp(self):
        self.organizer = create_member("open-owner@example.com", "Open", "Owner")
        self.organizer_client = APIClient()
        self.organizer_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(self.organizer)}")
        self.event = self.create_event("TOPEN123")
        self.invitation = self.invite(self.event, "invitee@example.com")

    def create_event(self, code):
        return Event.objects.create(
            code=code,
            name=f"Event {code}",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )

    def invite(self, event, email, *, member=None, sent=True, participant=True):
        if member is None:
            member = create_member(
                email,
                "Temp",
                "Invitee",
                access_level="temporary",
                contact_verified=False,
            )
            member.set_unusable_password()
            member.save(update_fields=["password"])
        if participant:
            Participant.objects.create(
                event=event,
                member=member,
                participant_name="Temp Invitee",
                availability_inperson=[0, 0],
                availability_virtual=[0, 0],
            )
        return EventInvitation.objects.create(
            event=event,
            member=member,
            email=email,
            invited_by=self.organizer,
            first_sent_at=timezone.now() if sent else None,
            last_sent_at=timezone.now() if sent else None,
        )

    def payload(self, invitation=None, **overrides):
        invitation = invitation or self.invitation
        return {
            "code": invitation.event.code,
            "invitationToken": str(invitation.access_token),
            **overrides,
        }

    def open(self, client=None, invitation=None, **extra):
        return (client or APIClient()).post(
            OPEN_URL, self.payload(invitation), format="json", **extra
        )

    def raw_cookie(self, client):
        return client.cookies[COOKIE].value

    def mint_session(self, invitation, secret="minted-secret", **fields):
        participant = Participant.objects.get(event=invitation.event, member=invitation.member)
        session = TemporaryEventSession.objects.create(
            member=invitation.member,
            participant=participant,
            invitation=invitation,
            secret_hash=hashlib.sha256(secret.encode()).hexdigest(),
            expires_at=fields.pop("expires_at", timezone.now() + timedelta(days=7)),
            **fields,
        )
        return session, f"{session.pk}.{secret}"

    def client_with_cookie(self, value):
        client = APIClient()
        client.cookies[COOKIE] = value
        return client
