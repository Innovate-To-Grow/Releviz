from datetime import UTC, datetime

from django.core.exceptions import ValidationError

from apps.scheduling.models import Event
from apps.scheduling.services.finalization import FinalizationError, normalize_final_time
from apps.scheduling.services.slots import build_event_slot_groups
from apps.scheduling.validators import validate_iana_timezone


def assert_daylight_saving_rules(case):
    spring = Event.objects.create(
        code="SPRINGDST",
        name="Spring",
        organizer=case.organizer,
        timezone="America/Los_Angeles",
        day_selection_type="specific_dates",
        specific_dates=["2026-03-08"],
        start_minutes=1 * 60,
        end_minutes=4 * 60,
        slot_minutes=30,
        meeting_duration_minutes=60,
    )
    spring_groups = build_event_slot_groups(spring)
    case.assertEqual(len(spring_groups[0].slots), 4)
    case.assertEqual(
        [(slot.local_start, slot.local_end) for slot in spring_groups[0].slots],
        [
            ("01:00", "01:30"),
            ("01:30", "03:00"),
            ("03:00", "03:30"),
            ("03:30", "04:00"),
        ],
    )
    spring_result = normalize_final_time(
        spring,
        starts_at=datetime(2026, 3, 8, 9, tzinfo=UTC),
        ends_at=datetime(2026, 3, 8, 10, tzinfo=UTC),
        channel="inperson",
        location="",
    )
    case.assertEqual(spring_result["slot_indices"], [0, 1])

    fall = Event.objects.create(
        code="FALLDST",
        name="Fall",
        organizer=case.organizer,
        timezone="America/Los_Angeles",
        day_selection_type="specific_dates",
        specific_dates=["2026-11-01"],
        start_minutes=0,
        end_minutes=3 * 60,
        slot_minutes=30,
        meeting_duration_minutes=60,
    )
    fall_slots = build_event_slot_groups(fall)[0].slots
    case.assertEqual(len(fall_slots), 8)
    repeated_one_am = [slot for slot in fall_slots if slot.local_start == "01:00"]
    case.assertEqual([slot.start_offset for slot in repeated_one_am], ["-07:00", "-08:00"])
    fallback_result = normalize_final_time(
        fall,
        starts_at=datetime.fromisoformat("2026-11-01T01:00:00-07:00"),
        ends_at=datetime.fromisoformat("2026-11-01T01:00:00-08:00"),
        channel="inperson",
        location="",
    )
    case.assertEqual(fallback_result["slot_indices"], [2, 3])

    weekly_spring = Event.objects.create(
        code="WEEKSPRING",
        name="Weekly spring",
        organizer=case.organizer,
        timezone="America/Los_Angeles",
        days=[0],
        start_minutes=60,
        end_minutes=4 * 60,
        slot_minutes=30,
        meeting_duration_minutes=60,
    )
    with case.assertRaisesMessage(FinalizationError, "nonexistent local slot"):
        normalize_final_time(
            weekly_spring,
            starts_at=datetime(2026, 3, 8, 9, tzinfo=UTC),
            ends_at=datetime(2026, 3, 8, 10, tzinfo=UTC),
            channel="inperson",
            location="",
        )

    weekly_fall = Event.objects.create(
        code="WEEKFALL",
        name="Weekly fall",
        organizer=case.organizer,
        timezone="America/Los_Angeles",
        days=[0],
        start_minutes=0,
        end_minutes=3 * 60,
        slot_minutes=30,
        meeting_duration_minutes=120,
    )
    with case.assertRaisesMessage(FinalizationError, "ambiguous local slot"):
        normalize_final_time(
            weekly_fall,
            starts_at=datetime(2026, 11, 1, 7, 30, tzinfo=UTC),
            ends_at=datetime(2026, 11, 1, 9, 30, tzinfo=UTC),
            channel="inperson",
            location="",
        )

    validate_iana_timezone("Europe/Paris")
    for invalid in ("Mars/Olympus", None):
        with case.subTest(invalid=invalid), case.assertRaises(ValidationError):
            validate_iana_timezone(invalid)
