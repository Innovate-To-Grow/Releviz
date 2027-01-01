from unittest.mock import patch

from django.test import SimpleTestCase

from apps.scheduling.services.slots import (
    SlotConfigurationError,
    api_slot_groups,
    build_event_slot_groups,
    event_slot_count,
)
from apps.scheduling.tests.slots.fixtures import event


class CountTests(SimpleTestCase):
    def test_fast_slot_count_matches_materialized_weekly_date_and_dst_geometry(self):
        candidates = [
            event(days=[3, 1, 3]),
            event(
                start_minutes=23 * 60,
                end_minutes=60,
                spans_next_day=True,
                days=[0, 6],
            ),
            event(
                day_selection_type="specific_dates",
                specific_dates=["2026-07-20", "2026-07-21"],
            ),
            event(
                start_minutes=60,
                end_minutes=4 * 60,
                timezone="America/Los_Angeles",
                day_selection_type="specific_dates",
                specific_dates=["2026-03-08"],
            ),
            event(
                start_minutes=0,
                end_minutes=3 * 60,
                timezone="America/Los_Angeles",
                day_selection_type="specific_dates",
                specific_dates=["2026-11-01"],
            ),
            event(
                start_minutes=23 * 60,
                end_minutes=60,
                spans_next_day=True,
                timezone="America/Los_Angeles",
                day_selection_type="specific_dates",
                specific_dates=["2026-07-20"],
            ),
        ]

        for candidate in candidates:
            with self.subTest(candidate=candidate):
                materialized = sum(len(group.slots) for group in build_event_slot_groups(candidate))
                self.assertEqual(event_slot_count(candidate), materialized)

        spring_forward = candidates[3]
        fall_back = candidates[4]
        self.assertEqual(event_slot_count(spring_forward), 4)
        self.assertEqual(event_slot_count(fall_back), 8)
        self.assertEqual(api_slot_groups(event())[0]["key"], "weekday:1")

    def test_fast_slot_count_does_not_materialize_slot_groups_and_enforces_cap(self):
        weekly = event(days=[1, 2])
        dated = event(
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
        )
        with patch(
            "apps.scheduling.services.slots.build_event_slot_groups",
            side_effect=AssertionError("slot geometry should not be built"),
        ):
            self.assertEqual(event_slot_count(weekly), 4)
            self.assertEqual(event_slot_count(dated), 2)

        exactly_one_thousand = event(
            start_minutes=0,
            end_minutes=12 * 60 + 30,
            slot_minutes=15,
            day_selection_type="specific_dates",
            specific_dates=[f"2026-07-{day:02d}" for day in range(1, 21)],
        )
        self.assertEqual(event_slot_count(exactly_one_thousand), 1000)

        over_limit = event(
            start_minutes=0,
            end_minutes=12 * 60 + 30,
            slot_minutes=15,
            day_selection_type="specific_dates",
            specific_dates=[f"2026-07-{day:02d}" for day in range(1, 22)],
        )
        with self.assertRaisesMessage(SlotConfigurationError, "at most 1000"):
            event_slot_count(over_limit)

    def test_fast_slot_count_rejects_invalid_group_configuration(self):
        candidates = [
            (event(days=[]), "valid days"),
            (event(days=[True]), "valid days"),
            (
                event(day_selection_type="specific_dates", specific_dates=None),
                "at least one date",
            ),
            (
                event(day_selection_type="specific_dates", specific_dates=("2026-07-20",)),
                "at least one date",
            ),
            (
                event(day_selection_type="specific_dates", specific_dates=["not-a-date"]),
                "valid ISO dates",
            ),
            (event(day_selection_type="other"), "Invalid daySelectionType"),
            (
                event(
                    start_minutes=2 * 60,
                    end_minutes=4 * 60,
                    timezone="America/Los_Angeles",
                    day_selection_type="specific_dates",
                    specific_dates=["2026-03-08"],
                ),
                "nonexistent local time",
            ),
        ]

        for candidate, message in candidates:
            with (
                self.subTest(message=message),
                self.assertRaisesMessage(SlotConfigurationError, message),
            ):
                event_slot_count(candidate)
