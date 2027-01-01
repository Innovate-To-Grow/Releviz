from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, EventInvitation, Participant


class ScaleOperationEdgeCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("operation-edge-owner@example.com", "Owner", "Edge")
        self.outsider = create_member("operation-edge-outsider@example.com", "Outside", "Edge")
        self.invitee = create_member("operation-edge-invitee@example.com", "Invitee", "Edge")
        self.event = Event.objects.create(
            code="OPSEDGE",
            name="Operation edge cases",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            slot_minutes=30,
        )
        self.participant = Participant.objects.create(
            event=self.event,
            member=self.invitee,
            participant_name="Invitee",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        EventInvitation.objects.create(
            event=self.event,
            email=self.invitee.email,
            member=self.invitee,
            invited_by=self.organizer,
        )
        self.authenticate(self.organizer)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")
