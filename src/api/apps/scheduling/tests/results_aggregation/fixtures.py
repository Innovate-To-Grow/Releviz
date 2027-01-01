from django.test import TestCase

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant


class AggregationDomainCase(TestCase):
    def setUp(self):
        self.organizer = create_member("organizer-results@example.com", "Org", "Owner")
        self.event = Event.objects.create(
            code="RESULTS1",
            name="Results",
            organizer=self.organizer,
            mode="mixed",
            start_minutes=9 * 60,
            end_minutes=9 * 60 + 15,
            slot_minutes=15,
            meeting_duration_minutes=15,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20", "2026-07-21"],
        )

    def add_participant(
        self,
        email,
        *,
        inperson=(0, 0),
        virtual=(0, 0),
        submitted=False,
        hidden=False,
    ):
        member = create_member(email)
        return Participant.objects.create(
            event=self.event,
            member=member,
            participant_name=member.display_name(),
            availability_inperson=list(inperson),
            availability_virtual=list(virtual),
            submitted=submitted,
            hidden=hidden,
        )
