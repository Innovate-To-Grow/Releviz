from datetime import UTC, datetime
from unittest.mock import patch

from django.test import SimpleTestCase

from apps.scheduling.services.slots import (
    SlotConfigurationError,
    event_slot_count,
    event_window_duration_minutes,
    parse_time_value,
    validate_minute_configuration,
)
from apps.scheduling.tests.slots.fixtures import event


class DurationTests(SimpleTestCase):
    def test_fast_slot_count_defensive_elapsed_time_checks(self):
        candidate = event(
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
        )
        with (
            patch(
                "apps.scheduling.services.slots.counts._resolve_boundary",
                side_effect=[
                    datetime(2026, 7, 20, 10, tzinfo=UTC),
                    datetime(2026, 7, 20, 9, tzinfo=UTC),
                ],
            ),
            self.assertRaisesMessage(SlotConfigurationError, "real elapsed time"),
        ):
            event_slot_count(candidate)

        with (
            patch(
                "apps.scheduling.services.slots.counts._resolve_boundary",
                side_effect=[
                    datetime(2026, 7, 20, 10, tzinfo=UTC),
                    datetime(2026, 7, 20, 10, 20, tzinfo=UTC),
                ],
            ),
            self.assertRaisesMessage(SlotConfigurationError, "cannot be divided"),
        ):
            event_slot_count(candidate)

    def test_time_parsing_and_minute_configuration_errors(self):
        self.assertEqual(parse_time_value("09:15", "startTime"), 9 * 60 + 15)
        for value, message in [
            ("9", "HH:MM"),
            ("24:00", "valid time"),
        ]:
            with (
                self.subTest(value=value),
                self.assertRaisesMessage(SlotConfigurationError, message),
            ):
                parse_time_value(value, "startTime")

        for candidate, message in [
            (event(start_minutes=-1), "startTime"),
            (event(end_minutes=24 * 60), "endTime"),
            (
                event(start_minutes=9 * 60, end_minutes=10 * 60, spans_next_day=True),
                "overnight event",
            ),
            (
                event(start_minutes=9 * 60, end_minutes=9 * 60),
                "must be different",
            ),
        ]:
            with (
                self.subTest(message=message),
                self.assertRaisesMessage(SlotConfigurationError, message),
            ):
                validate_minute_configuration(candidate)

        with self.assertRaisesMessage(SlotConfigurationError, "direction is invalid"):
            event_window_duration_minutes(event(start_minutes=9 * 60, end_minutes=9 * 60))
