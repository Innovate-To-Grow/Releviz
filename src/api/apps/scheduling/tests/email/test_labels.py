from datetime import UTC, datetime, timedelta, timezone

from django.test import SimpleTestCase

from apps.scheduling.models import FinalMeeting
from apps.scheduling.services.messages.formatting import (
    local_datetime,
    meeting_method_label,
    zone_label,
    zone_suffix,
)
from apps.scheduling.tests.email.fixtures import DEADLINE, NEW_YORK


class ZoneLabelTests(SimpleTestCase):
    def test_letter_abbreviations_are_kept(self):
        self.assertEqual(zone_label(datetime(2026, 1, 1, tzinfo=UTC)), "UTC")
        self.assertEqual(zone_label(DEADLINE.astimezone(NEW_YORK)), "EDT")

    def test_other_names_become_an_offset(self):
        for value, expected in (
            (local_datetime(DEADLINE, "Asia/Kathmandu"), "UTC+05:45"),
            (local_datetime(DEADLINE, "America/Sao_Paulo"), "UTC-03:00"),
            (datetime(2026, 1, 1, tzinfo=timezone(-timedelta(hours=3, minutes=30))), "UTC-03:30"),
            (datetime(2026, 1, 1, tzinfo=timezone(timedelta(hours=1), "MÉZ")), "UTC+01:00"),
            (datetime(2026, 1, 1, tzinfo=timezone(timedelta(0), "+00")), "UTC"),
        ):
            with self.subTest(expected=expected):
                self.assertEqual(zone_label(value), expected)

    def test_zone_suffix_names_the_zone_only_when_the_label_does_not(self):
        self.assertEqual(zone_suffix("UTC", "UTC"), "")
        self.assertEqual(zone_suffix("America/Los_Angeles", "PDT"), " (America/Los_Angeles)")
        self.assertEqual(zone_suffix("Etc/UTC", "UTC"), " (Etc/UTC)")
        # A zone the email could not show is never named next to the UTC fallback.
        self.assertEqual(zone_suffix("Mars/Base", "UTC"), "")
        self.assertEqual(zone_suffix("", "UTC"), "")


class MeetingMethodLabelTests(SimpleTestCase):
    def test_labels_come_from_the_model_choices(self):
        self.assertEqual(meeting_method_label("inperson"), "In person")
        self.assertEqual(meeting_method_label("virtual"), "Virtual")
        self.assertEqual(
            {value: meeting_method_label(value) for value, _ in FinalMeeting.CHANNEL_CHOICES},
            dict(FinalMeeting.CHANNEL_CHOICES),
        )

    def test_unknown_values_are_shown_as_stored(self):
        self.assertEqual(meeting_method_label("hybrid"), "hybrid")
        self.assertEqual(meeting_method_label(""), "")
