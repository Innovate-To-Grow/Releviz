from datetime import timedelta

from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.authn.models import ContactEmail, Member
from apps.scheduling.models import (
    Event,
    EventInvitation,
    Participant,
    TemporaryEventSession,
    UserEvent,
)


class EventInvitationUnifiedAuthCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.organizer = Member.objects.create_user(
            password="StrongPass123!",
            first_name="Event",
            last_name="Owner",
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.organizer,
            email_address="event-owner@example.com",
            email_type="primary",
            verified=True,
        )
        self.event = Event.objects.create(
            code="PROFILE1",
            name="Profile completion event",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="invite_only",
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )

    def create_temporary_invitee(self, email="invited-profile@example.com"):
        member = Member.objects.create_user(
            password=None,
            email=email,
            first_name="Invited Name",
            last_name="",
            is_active=True,
            access_level=Member.AccessLevel.TEMPORARY,
        )
        member.set_unusable_password()
        member.save(update_fields=["password", "updated_at"])
        contact = ContactEmail.objects.create(
            member=member,
            email_address=email,
            email_type="primary",
            verified=False,
        )
        participant = Participant.objects.create(
            event=self.event,
            member=member,
            participant_name="Invited Name",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        invitation = EventInvitation.objects.create(
            event=self.event,
            member=member,
            email=email,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        user_event = UserEvent.objects.create(
            event=self.event,
            member=member,
            role="participant",
        )
        session = TemporaryEventSession.objects.create(
            member=member,
            participant=participant,
            invitation=invitation,
            secret_hash=f"session-{member.pk}",
            expires_at=timezone.now() + timedelta(hours=1),
        )
        return member, contact, participant, invitation, user_event, session

    def request_event_auth(self, *, email, event_code=None):
        return self.client.post(
            "/authn/email-auth/request-code/",
            {
                "email": email,
                "source": "event_registration",
                "event": event_code or self.event.code,
                "next": f"/event?code={event_code or self.event.code}",
            },
            format="json",
        )
