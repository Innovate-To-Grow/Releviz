from datetime import UTC, datetime

from django.test import TestCase

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant, Weight

BEFORE_THE_DATES = datetime(2026, 7, 19, 12, tzinfo=UTC)


class RecommendationDomainCase(TestCase):
    def setUp(self):
        self.organizer = create_member("recommendation-organizer@example.com")

    def event(self, code, **overrides):
        values = {
            "name": code,
            "organizer": self.organizer,
            "mode": "inperson",
            "start_minutes": 9 * 60,
            "end_minutes": 9 * 60 + 30,
            "slot_minutes": 15,
            "days": [1],
            "timezone": "UTC",
        }
        values.update(overrides)
        values.setdefault("meeting_duration_minutes", values["slot_minutes"])
        return Event.objects.create(code=code, **values)

    def submit(self, event, values):
        member = create_member(f"{event.code.lower()}@example.com")
        slot_count = len(values)
        return Participant.objects.create(
            event=event,
            member=member,
            participant_name=member.display_name(),
            availability_inperson=list(values),
            availability_virtual=[0] * slot_count,
            submitted=True,
        )

    def respond(self, event, name, *, inperson, virtual=None, weight=None):
        """Submit one person's availability, optionally with an organizer weight."""

        member = create_member(f"{event.code.lower()}-{name.lower()}@example.com")
        participant = Participant.objects.create(
            event=event,
            member=member,
            participant_name=name,
            availability_inperson=list(inperson),
            availability_virtual=list(virtual if virtual is not None else [0] * len(inperson)),
            submitted=True,
        )
        if weight is not None:
            Weight.objects.create(event=event, participant=participant, weight=weight)
        return participant

    def dated_event(self, code, dates, **overrides):
        """Half-hour slots from 09:00 to 13:00 and an hour-long meeting per date."""

        values = {
            "end_minutes": 13 * 60,
            "slot_minutes": 30,
            "meeting_duration_minutes": 60,
            "day_selection_type": "specific_dates",
            "specific_dates": list(dates),
        }
        values.update(overrides)
        return self.event(code, **values)

    @staticmethod
    def marks(slot_total, indices, value=1):
        return [value if index in indices else 0 for index in range(slot_total)]
