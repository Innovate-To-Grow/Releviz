from django.test import TestCase

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event


class TemporaryAccountCoverageCase(TestCase):
    def setUp(self):
        self.organizer = create_member("owner@example.com", "Event", "Owner")
        self.outsider = create_member("outsider@example.com", "Other", "Member")
        self.event = self.create_event("COVER001")

    def create_event(self, code, *, status=Event.Status.ACTIVE):
        return Event.objects.create(
            code=code,
            name="Coverage planning",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            status=status,
        )
