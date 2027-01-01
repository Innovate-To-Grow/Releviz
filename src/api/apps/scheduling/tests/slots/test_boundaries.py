from datetime import UTC, datetime
from unittest.mock import patch

from django.test import SimpleTestCase

from apps.scheduling.services.slots import SlotConfigurationError, build_event_slot_groups
from apps.scheduling.tests.slots.fixtures import event


class BoundariesTests(SimpleTestCase):
    def test_invalid_day_and_date_configurations(self):
        for candidate, message in [
            (event(days=[]), "valid days"),
            (event(days=[7]), "valid days"),
            (
                event(day_selection_type="specific_dates", specific_dates=[]),
                "at least one date",
            ),
            (
                event(
                    day_selection_type="specific_dates",
                    specific_dates=["not-a-date"],
                ),
                "valid ISO dates",
            ),
            (
                event(
                    start_minutes=0,
                    end_minutes=23 * 60 + 45,
                    slot_minutes=15,
                    day_selection_type="specific_dates",
                    specific_dates=[f"2026-07-{day:02d}" for day in range(1, 12)],
                ),
                "at most 1000 availability slots",
            ),
            (event(day_selection_type="other"), "Invalid daySelectionType"),
        ]:
            with (
                self.subTest(message=message),
                self.assertRaisesMessage(SlotConfigurationError, message),
            ):
                build_event_slot_groups(candidate)

    def test_specific_date_overnight_and_nonexistent_boundaries(self):
        overnight = event(
            start_minutes=23 * 60,
            end_minutes=60,
            spans_next_day=True,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
        )
        slots = build_event_slot_groups(overnight)[0].slots
        self.assertEqual(len(slots), 4)
        self.assertEqual(slots[-1].end_day_offset, 1)

        nonexistent = event(
            start_minutes=2 * 60,
            end_minutes=4 * 60,
            timezone="America/Los_Angeles",
            day_selection_type="specific_dates",
            specific_dates=["2026-03-08"],
        )
        with self.assertRaisesMessage(SlotConfigurationError, "nonexistent local time"):
            build_event_slot_groups(nonexistent)

    def test_defensive_elapsed_time_checks(self):
        candidate = event(
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
        )
        with (
            patch(
                "apps.scheduling.services.slots.groups._resolve_boundary",
                side_effect=[
                    datetime(2026, 7, 20, 10, tzinfo=UTC),
                    datetime(2026, 7, 20, 9, tzinfo=UTC),
                ],
            ),
            self.assertRaisesMessage(SlotConfigurationError, "real elapsed time"),
        ):
            build_event_slot_groups(candidate)

        with (
            patch(
                "apps.scheduling.services.slots.groups._resolve_boundary",
                side_effect=[
                    datetime(2026, 7, 20, 10, tzinfo=UTC),
                    datetime(2026, 7, 20, 10, 20, tzinfo=UTC),
                ],
            ),
            self.assertRaisesMessage(SlotConfigurationError, "cannot be divided"),
        ):
            build_event_slot_groups(candidate)
