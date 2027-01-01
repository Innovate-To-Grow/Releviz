import re
import uuid
from datetime import UTC, datetime

from django.test import SimpleTestCase, TestCase, override_settings

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventInvitation, FinalMeeting
from apps.scheduling.services.finalization import (
    final_confirmation_body,
    final_confirmation_html_body,
)
from apps.scheduling.services.invitations import invitation_body, invitation_html_body
from apps.scheduling.services.messages.formatting import nowrap_times
from apps.scheduling.services.messages.ics import final_meeting_ics
from apps.scheduling.tests.email.fixtures import DEADLINE, NBSP


def detail_rows(html: str) -> list[tuple[str, str]]:
    labels = re.findall(r'class="email-details-label"[^>]*>([^<]*)<', html)
    values = re.findall(r'class="email-details-value"[^>]*>([^<]*)<', html)
    return list(zip(labels, values, strict=True))


def ics_description(content: str) -> str:
    (line,) = [
        line
        for line in content.replace("\r\n ", "").split("\r\n")
        if line.startswith("DESCRIPTION:")
    ]
    return line


@override_settings(FRONTEND_URL="https://app.releviz.test")
class EventEmailTimeTests(TestCase):
    maxDiff = None

    def setUp(self):
        self.organizer = create_member("times-owner@example.com", "Olive", "Owner")
        self.event = Event.objects.create(
            code="TIMES1",
            name="Planning, round 2",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            timezone="America/New_York",
            response_deadline=DEADLINE,
        )
        self.meeting = FinalMeeting(
            starts_at=datetime(2026, 9, 28, 14, 0, tzinfo=UTC),
            ends_at=datetime(2026, 9, 28, 15, 30, tzinfo=UTC),
            timezone="America/New_York",
            channel="virtual",
            location="   ",
            calendar_uid="times@releviz",
            confirmed_at=datetime(2026, 9, 1, 12, 0, tzinfo=UTC),
        )

    def invitation(self):
        return EventInvitation(
            event=self.event, email="ada@example.com", access_token=uuid.UUID(int=1)
        )

    def test_deadline_is_shown_in_the_event_zone_and_named_when_the_label_does_not(self):
        invitation = self.invitation()
        body = invitation_body(invitation)
        self.assertIn(
            "\n\nPlease respond by Friday, October 9, 2026 at 1:00 PM EDT (America/New_York).\n\n",
            body,
        )
        self.assertNotIn("2026-10-09", body)
        self.assertIn(
            ("Respond by", f"Friday, October 9, 2026 at 1:00{NBSP}PM{NBSP}EDT (America/New_York)"),
            detail_rows(invitation_html_body(invitation)),
        )

        self.event.timezone = "UTC"
        self.assertIn(
            "\n\nPlease respond by Friday, October 9, 2026 at 5:00 PM UTC.\n\n",
            invitation_body(invitation),
        )
        self.assertIn(
            ("Respond by", f"Friday, October 9, 2026 at 5:00{NBSP}PM{NBSP}UTC"),
            detail_rows(invitation_html_body(invitation, reminder=True)),
        )

    def test_only_the_html_parts_keep_times_on_one_line(self):
        invitation = self.invitation()
        self.assertNotIn(NBSP, invitation_body(invitation))
        self.assertNotIn(NBSP, final_confirmation_body(self.event, self.meeting))
        self.assertNotIn(NBSP, final_meeting_ics(self.event, self.meeting).content)
        self.assertIn(f"1:00{NBSP}PM{NBSP}EDT", invitation_html_body(invitation))
        self.assertIn(
            f"10:00{NBSP}AM to 11:30{NBSP}AM{NBSP}EDT",
            final_confirmation_html_body(self.event, self.meeting),
        )

    def test_confirmation_without_a_location_has_no_location_line_or_row(self):
        self.assertEqual(
            final_confirmation_body(self.event, self.meeting),
            "The final meeting time for Planning, round 2 is confirmed.\n\n"
            "When: Monday, September 28, 2026, 10:00 AM to 11:30 AM EDT\n"
            "Timezone: America/New_York\n"
            "Method: Virtual\n"
            "Event: https://app.releviz.test/event?code=TIMES1\n\n"
            "A calendar invitation is attached.",
        )
        self.assertEqual(
            detail_rows(final_confirmation_html_body(self.event, self.meeting)),
            [
                ("When", f"Monday, September 28, 2026, 10:00{NBSP}AM to 11:30{NBSP}AM{NBSP}EDT"),
                ("Timezone", "America/New_York"),
                ("Method", "Virtual"),
            ],
        )

    def test_confirmation_with_a_location_lists_it_last(self):
        self.meeting.timezone = "UTC"
        self.meeting.channel = "inperson"
        self.meeting.location = "Room 4B"
        self.assertIn(
            "\n\nWhen: Monday, September 28, 2026, 2:00 PM to 3:30 PM UTC\n"
            "Timezone: UTC\n"
            "Method: In person\n"
            "Location: Room 4B\n"
            "Event: ",
            final_confirmation_body(self.event, self.meeting),
        )
        self.assertEqual(
            detail_rows(final_confirmation_html_body(self.event, self.meeting)),
            [
                ("When", f"Monday, September 28, 2026, 2:00{NBSP}PM to 3:30{NBSP}PM{NBSP}UTC"),
                ("Timezone", "UTC"),
                ("Method", "In person"),
                ("Location", "Room 4B"),
            ],
        )

    def test_calendar_description_names_a_zone_its_label_does_not(self):
        self.assertEqual(
            ics_description(final_meeting_ics(self.event, self.meeting).content),
            "DESCRIPTION:Confirmed for Monday\\, September 28\\, 2026\\, 10:00 AM to 11:30 AM "
            "EDT (America/New_York). Event page: https://app.releviz.test/event?code=TIMES1",
        )
        self.assertEqual(
            ics_description(final_meeting_ics(self.event, self.meeting, canceled=True).content),
            "DESCRIPTION:Planning\\, round 2 is no longer confirmed for Monday\\, September 28\\, "
            "2026\\, 10:00 AM to 11:30 AM EDT (America/New_York).",
        )

        self.meeting.timezone = "UTC"
        self.assertEqual(
            ics_description(final_meeting_ics(self.event, self.meeting).content),
            "DESCRIPTION:Confirmed for Monday\\, September 28\\, 2026\\, 2:00 PM to 3:30 PM UTC. "
            "Event page: https://app.releviz.test/event?code=TIMES1",
        )
        self.assertEqual(
            ics_description(final_meeting_ics(self.event, self.meeting, canceled=True).content),
            "DESCRIPTION:Planning\\, round 2 is no longer confirmed for Monday\\, September 28\\, "
            "2026\\, 2:00 PM to 3:30 PM UTC.",
        )


class NowrapTimesTests(SimpleTestCase):
    def test_a_time_its_period_and_its_zone_stay_together(self):
        self.assertEqual(
            nowrap_times("Monday, September 28, 2026, 10:00 AM to 11:00 AM EDT"),
            f"Monday, September 28, 2026, 10:00{NBSP}AM to 11:00{NBSP}AM{NBSP}EDT",
        )
        self.assertEqual(
            nowrap_times("Wednesday, July 1, 2026 at 12:00 PM UTC+04:00"),
            f"Wednesday, July 1, 2026 at 12:00{NBSP}PM{NBSP}UTC+04:00",
        )
        self.assertEqual(
            nowrap_times("Sunday, November 1, 2026 at 1:30 AM EST (America/New_York)"),
            f"Sunday, November 1, 2026 at 1:30{NBSP}AM{NBSP}EST (America/New_York)",
        )

    def test_the_word_between_two_times_and_other_text_are_left_alone(self):
        self.assertEqual(
            nowrap_times("10:00 AM to 11:00 AM UTC"), f"10:00{NBSP}AM to 11:00{NBSP}AM{NBSP}UTC"
        )
        self.assertEqual(nowrap_times("Room 4B, AM wing"), "Room 4B, AM wing")
        self.assertEqual(nowrap_times("America/New_York"), "America/New_York")
