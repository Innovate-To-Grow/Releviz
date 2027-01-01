from datetime import UTC, datetime, timedelta

from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, FinalMeeting, Participant
from apps.scheduling.services.finalization import (
    FinalizationError,
    cancel_active_final_meeting,
    normalize_final_time,
)
from apps.scheduling.tests.finalization_meetings.fixtures import FinalizationDomainCase, stored
from apps.scheduling.tests.finalization_time.daylight_saving import assert_daylight_saving_rules


class ValidationTests(FinalizationDomainCase):
    def test_time_validation_timezone_dst_and_midnight_rules(self):
        naive = datetime(2026, 7, 20, 9)
        with self.assertRaisesMessage(FinalizationError, "explicit UTC offset"):
            normalize_final_time(
                self.event,
                starts_at=naive,
                ends_at=naive + timedelta(hours=1),
                channel="inperson",
                location="",
            )
        with self.assertRaisesMessage(FinalizationError, "after its start"):
            self.normalized(start_hour=10, end_hour=10)
        with self.assertRaisesMessage(FinalizationError, "not valid"):
            self.normalized(channel="")
        with self.assertRaisesMessage(FinalizationError, "30-minute slots"):
            normalize_final_time(
                self.event,
                starts_at=datetime(2026, 7, 20, 16, 10, tzinfo=UTC),
                ends_at=datetime(2026, 7, 20, 17, 10, tzinfo=UTC),
                channel="inperson",
                location="",
            )
        with self.assertRaisesMessage(FinalizationError, "configured event date"):
            self.normalized(start_hour=8, end_hour=9)
        with self.assertRaisesMessage(FinalizationError, "configured event date"):
            normalize_final_time(
                self.event,
                starts_at=datetime(2026, 7, 22, 16, tzinfo=UTC),
                ends_at=datetime(2026, 7, 22, 17, tzinfo=UTC),
                channel="inperson",
                location="",
            )
        with self.assertRaisesMessage(FinalizationError, "location is too long"):
            self.normalized(location="x" * 501)

        weekly = Event.objects.create(
            code="WEEKFINAL",
            name="Weekly",
            organizer=self.organizer,
            mode="virtual",
            timezone="UTC",
            days=[1],
            start_minutes=9 * 60,
            end_minutes=11 * 60,
            slot_minutes=30,
            meeting_duration_minutes=60,
        )
        with self.assertRaisesMessage(FinalizationError, "not enabled"):
            normalize_final_time(
                weekly,
                starts_at=datetime(2026, 7, 21, 9, tzinfo=UTC),
                ends_at=datetime(2026, 7, 21, 10, tzinfo=UTC),
                channel="virtual",
                location="",
            )
        valid_weekly = normalize_final_time(
            weekly,
            starts_at=datetime(2026, 7, 20, 9, tzinfo=UTC),
            ends_at=datetime(2026, 7, 20, 10, tzinfo=UTC),
            channel="virtual",
            location="",
        )
        self.assertEqual(valid_weekly["slot_indices"], [0, 1])
        self.assertEqual(valid_weekly["location"], "Online")

        midnight = Event.objects.create(
            code="MIDNIGHT",
            name="Midnight",
            organizer=self.organizer,
            timezone="UTC",
            days=[1],
            start_minutes=23 * 60,
            end_minutes=0,
            slot_minutes=30,
            spans_next_day=True,
            meeting_duration_minutes=60,
        )
        normalized_midnight = normalize_final_time(
            midnight,
            starts_at=datetime(2026, 7, 20, 23, tzinfo=UTC),
            ends_at=datetime(2026, 7, 21, 0, tzinfo=UTC),
            channel="inperson",
            location="",
        )
        self.assertEqual(normalized_midnight["slot_indices"], [0, 1])
        self.assertEqual(normalized_midnight["location"], "Location to be confirmed")
        overnight = Event.objects.create(
            code="OVERNIGHT",
            name="Overnight",
            organizer=self.organizer,
            mode="virtual",
            timezone="UTC",
            days=[1],
            start_minutes=23 * 60,
            end_minutes=2 * 60,
            slot_minutes=30,
            spans_next_day=True,
            meeting_duration_minutes=60,
        )
        overnight_result = normalize_final_time(
            overnight,
            starts_at=datetime(2026, 7, 21, 0, 30, tzinfo=UTC),
            ends_at=datetime(2026, 7, 21, 1, 30, tzinfo=UTC),
            channel="virtual",
            location="",
        )
        self.assertEqual(overnight_result["slot_indices"], [3, 4])

        assert_daylight_saving_rules(self)

        fallback_event = Event.objects.create(
            code="CANCELFALL",
            name="Cancellation fallback",
            organizer=self.organizer,
        )
        fallback_participant = create_member("cancel-fallback@example.com")
        Participant.objects.create(
            event=fallback_event,
            member=fallback_participant,
            participant_name="Cancellation Fallback",
            availability_inperson=stored([0] * 80),
            availability_virtual=stored([0] * 80),
        )
        FinalMeeting.objects.create(
            event=fallback_event,
            starts_at=datetime(2026, 7, 20, 9, tzinfo=UTC),
            ends_at=datetime(2026, 7, 20, 10, tzinfo=UTC),
            timezone="UTC",
            channel="inperson",
            location="Room",
            calendar_uid=f"final-{fallback_event.event_id}@releviz",
            confirmed_by=self.organizer,
            confirmed_at=timezone.now(),
        )
        fallback_jobs = cancel_active_final_meeting(fallback_event)
        self.assertEqual(fallback_jobs, [])
