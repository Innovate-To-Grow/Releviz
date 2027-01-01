from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, Participant


class AggregationPermissionApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("organizer-api-results@example.com", "Org", "Owner")
        self.first = create_member("first-api-results@example.com", "First", "Person")
        self.second = create_member("second-api-results@example.com", "Second", "Person")
        self.unsubmitted = create_member("draft-api-results@example.com", "Draft", "Person")
        self.unrelated = create_member("unrelated-api-results@example.com", "Other", "Person")
        self.event = Event.objects.create(
            code="APIRESULT",
            name="API Results",
            organizer=self.organizer,
            mode="inperson",
            start_minutes=9 * 60,
            end_minutes=10 * 60 + 45,
            slot_minutes=15,
            days=[1],
            participant_view_permission="own_only",
        )
        self.first_participant = Participant.objects.create(
            event=self.event,
            member=self.first,
            participant_name="First Person",
            availability_inperson=[1] * 7,
            availability_virtual=[0] * 7,
            submitted=True,
        )
        self.second_participant = Participant.objects.create(
            event=self.event,
            member=self.second,
            participant_name="Second Person",
            availability_inperson=[0] * 7,
            availability_virtual=[0] * 7,
            submitted=True,
        )
        self.draft_participant = Participant.objects.create(
            event=self.event,
            member=self.unsubmitted,
            participant_name="Draft Person",
            availability_inperson=[0] * 7,
            availability_virtual=[0] * 7,
            submitted=False,
        )

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")
