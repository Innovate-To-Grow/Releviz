from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase, override_settings
from django.utils import translation

from apps.scheduling.services.messages.formatting import (
    format_email_datetime,
    format_email_time_range,
    local_datetime,
    meeting_method_label,
)
from apps.scheduling.tests.email.fixtures import DEADLINE, NEW_YORK


class EmailDatetimeTests(SimpleTestCase):
    def test_utc(self):
        self.assertEqual(
            format_email_datetime(DEADLINE, "UTC"), "Friday, October 9, 2026 at 5:00 PM UTC"
        )

    def test_daylight_saving_zone_in_summer_and_winter(self):
        self.assertEqual(
            format_email_datetime(DEADLINE, "America/New_York"),
            "Friday, October 9, 2026 at 1:00 PM EDT",
        )
        self.assertEqual(
            format_email_datetime(datetime(2026, 1, 15, 17, 0, tzinfo=UTC), "America/New_York"),
            "Thursday, January 15, 2026 at 12:00 PM EST",
        )

    def test_zones_without_a_letter_abbreviation_show_their_offset(self):
        moment = datetime(2026, 7, 1, 8, 0, tzinfo=UTC)
        for tz_name, expected in (
            ("Asia/Dubai", "Wednesday, July 1, 2026 at 12:00 PM UTC+04:00"),
            ("America/Sao_Paulo", "Wednesday, July 1, 2026 at 5:00 AM UTC-03:00"),
            ("Asia/Kathmandu", "Wednesday, July 1, 2026 at 1:45 PM UTC+05:45"),
            ("Asia/Kolkata", "Wednesday, July 1, 2026 at 1:30 PM IST"),
        ):
            with self.subTest(tz_name=tz_name):
                self.assertEqual(format_email_datetime(moment, tz_name), expected)

    def test_twelve_hour_clock(self):
        for hour, minute, expected in (
            (0, 0, "Monday, March 2, 2026 at 12:00 AM UTC"),
            (12, 0, "Monday, March 2, 2026 at 12:00 PM UTC"),
            (9, 5, "Monday, March 2, 2026 at 9:05 AM UTC"),
            (23, 59, "Monday, March 2, 2026 at 11:59 PM UTC"),
        ):
            with self.subTest(hour=hour, minute=minute):
                moment = datetime(2026, 3, 2, hour, minute, tzinfo=UTC)
                self.assertEqual(format_email_datetime(moment, "UTC"), expected)

    def test_naive_values_are_utc_and_aware_values_are_converted(self):
        self.assertEqual(
            format_email_datetime(datetime(2026, 3, 2, 9, 5), "America/New_York"),
            "Monday, March 2, 2026 at 4:05 AM EST",
        )
        self.assertEqual(
            format_email_datetime(datetime(2026, 3, 2, 9, 5, tzinfo=ZoneInfo("Asia/Tokyo")), "UTC"),
            "Monday, March 2, 2026 at 12:05 AM UTC",
        )

    def test_unknown_or_empty_zones_fall_back_to_utc(self):
        for tz_name in ("Mars/Base", "", "/etc/passwd"):
            with self.subTest(tz_name=tz_name):
                self.assertEqual(
                    format_email_datetime(DEADLINE, tz_name),
                    "Friday, October 9, 2026 at 5:00 PM UTC",
                )
                self.assertEqual(local_datetime(DEADLINE, tz_name).utcoffset(), timedelta(0))

    def test_output_does_not_follow_the_active_language(self):
        with override_settings(LANGUAGE_CODE="de"), translation.override("de"):
            self.assertEqual(
                format_email_datetime(DEADLINE, "Europe/Berlin"),
                "Friday, October 9, 2026 at 7:00 PM CEST",
            )
            self.assertEqual(meeting_method_label("inperson"), "In person")


class EmailTimeRangeTests(SimpleTestCase):
    def test_same_day(self):
        self.assertEqual(
            format_email_time_range(
                datetime(2026, 9, 28, 10, tzinfo=UTC), datetime(2026, 9, 28, 11, tzinfo=UTC), "UTC"
            ),
            "Monday, September 28, 2026, 10:00 AM to 11:00 AM UTC",
        )
        self.assertEqual(
            format_email_time_range(
                datetime(2026, 10, 5, 7, tzinfo=UTC),
                datetime(2026, 10, 5, 8, tzinfo=UTC),
                "Europe/Berlin",
            ),
            "Monday, October 5, 2026, 9:00 AM to 10:00 AM CEST",
        )

    def test_crossing_local_midnight_spells_out_both_ends(self):
        self.assertEqual(
            format_email_time_range(
                datetime(2026, 9, 28, 23, tzinfo=UTC),
                datetime(2026, 9, 29, 0, 30, tzinfo=UTC),
                "UTC",
            ),
            "Monday, September 28, 2026 at 11:00 PM UTC to "
            "Tuesday, September 29, 2026 at 12:30 AM UTC",
        )

    def test_dates_are_compared_in_the_local_zone_not_utc(self):
        # 03:00Z to 04:30Z is one UTC date but crosses midnight in New York.
        self.assertEqual(
            format_email_time_range(
                datetime(2026, 9, 29, 3, tzinfo=UTC),
                datetime(2026, 9, 29, 4, 30, tzinfo=UTC),
                "America/New_York",
            ),
            "Monday, September 28, 2026 at 11:00 PM EDT to "
            "Tuesday, September 29, 2026 at 12:30 AM EDT",
        )
        # 23:00Z to 01:00Z crosses UTC midnight but is one evening in New York.
        self.assertEqual(
            format_email_time_range(
                datetime(2026, 9, 28, 23, tzinfo=UTC),
                datetime(2026, 9, 29, 1, tzinfo=UTC),
                "America/New_York",
            ),
            "Monday, September 28, 2026, 7:00 PM to 9:00 PM EDT",
        )

    def test_crossing_a_daylight_saving_switch_spells_out_both_ends(self):
        # 1:30 AM happens twice on November 1: first in EDT, then in EST.
        starts_at = datetime(2026, 11, 1, 1, 30, tzinfo=NEW_YORK)
        ends_at = datetime(2026, 11, 1, 1, 30, fold=1, tzinfo=NEW_YORK)
        self.assertEqual(ends_at.astimezone(UTC) - starts_at.astimezone(UTC), timedelta(hours=1))
        self.assertEqual(
            format_email_time_range(
                starts_at.astimezone(UTC), ends_at.astimezone(UTC), "America/New_York"
            ),
            "Sunday, November 1, 2026 at 1:30 AM EDT to Sunday, November 1, 2026 at 1:30 AM EST",
        )
