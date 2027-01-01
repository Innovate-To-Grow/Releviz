"""Shared organizer workflow for invitation previews and delivery checks."""

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, EventInvitation, UserEvent
from apps.scheduling.services.invitations import create_or_reuse_managed_participant


class RosterDeliveryCase(TestCase):
    def create_roster_event(self, owner, code, name, **fields):
        self.organizer = create_member(owner, "Olive", "Organizer")
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(self.organizer)}")
        self.event = Event.objects.create(
            code=code,
            name=name,
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            **fields,
        )
        UserEvent.objects.create(member=self.organizer, event=self.event, role="organizer")

    def add_person(self, name, email="", *, managed=False):
        return create_or_reuse_managed_participant(
            event=self.event,
            organizer=self.organizer,
            name=name,
            email=email,
            organizer_managed=managed,
        )["participant"]

    def invitation_for(self, participant):
        return EventInvitation.objects.get(event=self.event, member=participant.member)

    def post(self, payload):
        return self.client.post(
            f"/events/roster/invitations?code={self.event.code}",
            payload,
            format="json",
        )
