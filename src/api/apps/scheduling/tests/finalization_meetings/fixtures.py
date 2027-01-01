from datetime import UTC, datetime

from django.test import TestCase
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventInvitation, Participant, Weight
from apps.scheduling.services.finalization import normalize_final_time


def stored(values):
    return list(values)


class FinalizationDomainCase(TestCase):
    def setUp(self):
        self.organizer = create_member("final-organizer@example.com", "Org", "Owner")
        self.other = create_member("final-other@example.com", "Other", "User")
        self.event = Event.objects.create(
            code="FINALDOM",
            name="Final Domain",
            organizer=self.organizer,
            mode="mixed",
            location="Room 101",
            timezone="America/Los_Angeles",
            start_minutes=9 * 60,
            end_minutes=12 * 60,
            slot_minutes=30,
            meeting_duration_minutes=120,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20", "2026-07-21"],
            status=Event.Status.ACTIVE,
            opened_at=timezone.now(),
        )
        self.members = {}

    def participant(
        self,
        label,
        values,
        *,
        submitted=True,
        hidden=False,
        included=True,
    ):
        member = create_member(f"{label}@example.com", label.title(), "Person")
        participant = Participant.objects.create(
            event=self.event,
            member=member,
            participant_name=member.display_name(),
            availability_inperson=stored(values),
            availability_virtual=stored(values),
            submitted=submitted,
            hidden=hidden,
        )
        if not included:
            Weight.objects.create(
                event=self.event,
                participant=participant,
                included=included,
            )
        EventInvitation.objects.create(
            event=self.event,
            email=member.email,
            member=member,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        self.members[label] = member
        return participant

    def normalized(self, *, start_hour=9, end_hour=11, channel="inperson", location=""):
        return normalize_final_time(
            self.event,
            starts_at=datetime(2026, 7, 20, start_hour + 7, tzinfo=UTC),
            ends_at=datetime(2026, 7, 20, end_hour + 7, tzinfo=UTC),
            channel=channel,
            location=location,
        )

    def seed_responses(self):
        self.participant("available", [1, 1, 1, 1] + [0] * 8)
        self.participant("partial", [1, 1, 0.5, 0.5] + [0] * 8)
        self.participant("unavailable", [0] * 12)
        self.participant("unanswered", [0] * 12, submitted=False)
        self.participant("hidden", [1, 1, 1, 1] + [0] * 8, hidden=True)
        self.participant(
            "excluded",
            [1, 1, 1, 1] + [0] * 8,
            included=False,
        )
        EventInvitation.objects.create(
            event=self.event,
            email="manual@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )

    def review_row(self, label, **fields):
        return {
            "participantId": str(self.members[label].pk),
            "name": f"{label.title()} Person",
            **fields,
        }
