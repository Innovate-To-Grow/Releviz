from datetime import UTC, datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase

from apps.scheduling.services.finalization import FinalizationError, normalize_final_time
from apps.scheduling.services.finalization.slot_matching import (
    _matching_absolute_slot_indices,
    _weekly_slot_indices,
)
from apps.scheduling.services.slots import EventSlotGroup
from apps.scheduling.tests.slots.fixtures import event


class FinalizationTests(SimpleTestCase):
    def test_finalization_defensive_slot_matching(self):
        malformed = event(
            day_selection_type="specific_dates",
            specific_dates=None,
        )
        with self.assertRaisesMessage(FinalizationError, "at least one date"):
            normalize_final_time(
                malformed,
                starts_at=datetime(2026, 7, 20, 9, tzinfo=UTC),
                ends_at=datetime(2026, 7, 20, 10, tzinfo=UTC),
                channel="inperson",
                location="",
            )

        empty_group = EventSlotGroup(key="empty", label="Empty", slots=())
        with (
            patch(
                "apps.scheduling.services.finalization.slot_matching.build_event_slot_groups",
                return_value=(empty_group,),
            ),
            self.assertRaisesMessage(FinalizationError, "configured event date"),
        ):
            _matching_absolute_slot_indices(
                event(slot_minutes=30),
                datetime(2026, 7, 20, 9, tzinfo=UTC),
                datetime(2026, 7, 20, 10, tzinfo=UTC),
            )

        weekly = event(start_minutes=9 * 60, end_minutes=11 * 60)
        with self.assertRaisesMessage(FinalizationError, "align to 30-minute"):
            _weekly_slot_indices(
                weekly,
                datetime(2026, 7, 20, 9, 15, tzinfo=UTC),
                datetime(2026, 7, 20, 9, 45, tzinfo=UTC),
                ZoneInfo("UTC"),
            )

        with (
            patch(
                "apps.scheduling.services.finalization.slot_matching.valid_localizations",
                return_value=(datetime(2026, 7, 20, 8, tzinfo=UTC),),
            ),
            self.assertRaisesMessage(FinalizationError, "align to 30-minute"),
        ):
            _weekly_slot_indices(
                weekly,
                datetime(2026, 7, 20, 9, tzinfo=UTC),
                datetime(2026, 7, 20, 10, tzinfo=UTC),
                ZoneInfo("UTC"),
            )

    def test_finalization_requires_the_configured_meeting_duration(self):
        candidate = event(
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
            meeting_duration_minutes=30,
        )
        with self.assertRaisesMessage(FinalizationError, "exactly 30 minutes"):
            normalize_final_time(
                candidate,
                starts_at=datetime(2026, 7, 20, 9, tzinfo=UTC),
                ends_at=datetime(2026, 7, 20, 10, tzinfo=UTC),
                channel="inperson",
                location="",
            )

        normalized = normalize_final_time(
            candidate,
            starts_at=datetime(2026, 7, 20, 9, tzinfo=UTC),
            ends_at=datetime(2026, 7, 20, 9, 30, tzinfo=UTC),
            channel="inperson",
            location="",
        )
        self.assertEqual(normalized["slot_indices"], [0])
