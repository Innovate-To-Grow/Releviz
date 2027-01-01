import uuid

from django.test import override_settings
from django.utils import timezone

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.services.finalization import confirm_final_meeting
from apps.scheduling.services.messages.ics import final_meeting_ics
from apps.scheduling.tests.finalization_meetings.fixtures import FinalizationDomainCase, stored


class CalendarTests(FinalizationDomainCase):
    @override_settings(FRONTEND_URL="https://app.example.com")
    def test_calendar_content_is_stable_and_timezone_explicit(self):
        normalized = self.normalized()
        calendar_attendee = create_member("calendar-attendee@example.com")
        Participant.objects.create(
            event=self.event,
            member=calendar_attendee,
            participant_name="Calendar Attendee",
            availability_inperson=stored([0] * 12),
            availability_virtual=stored([0] * 12),
        )
        EventInvitation.objects.create(
            event=self.event,
            email="calendar-attendee@example.com",
            member=calendar_attendee,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        result = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=1,
            idempotency_key=uuid.uuid4(),
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            channel="inperson",
            location="Room; 101",
        )
        meeting = result["meeting"]
        attachment = final_meeting_ics(self.event, meeting)
        self.assertEqual(attachment.filename, "releviz-FINALDOM-final.ics")
        self.assertIn("METHOD:REQUEST", attachment.content)
        self.assertIn(f"UID:{meeting.calendar_uid}", attachment.content)
        self.assertIn("SEQUENCE:0", attachment.content)
        self.assertIn("X-WR-TIMEZONE:America/Los_Angeles", attachment.content)
        self.assertIn("DTSTART:20260720T160000Z", attachment.content)
        self.assertIn("DTEND:20260720T180000Z", attachment.content)
        self.assertIn("LOCATION:Room\\; 101", attachment.content)
        self.assertIn("https://app.example.com/event?code=FINALDOM", attachment.content)
        confirmation_content = result["jobs"][0].attachments[0]["content"]
        self.assertIn("ORGANIZER:mailto:final-organizer@example.com", confirmation_content)
        self.assertIn(
            "ATTENDEE;RSVP=TRUE:mailto:",
            confirmation_content,
        )
        self.event.name = "Long\r\n" + ("é" * 100)
        folded = final_meeting_ics(self.event, meeting)
        physical_lines = folded.content.split("\r\n")
        self.assertTrue(any(line.startswith(" ") for line in physical_lines))
        self.assertTrue(all(len(line.encode("utf-8")) <= 75 for line in physical_lines))

        no_email = create_member("calendar-no-email@example.com")
        ContactEmail.objects.filter(member=no_email).delete()
        no_email.email = ""
        no_email.save(update_fields=["email"])
        self.event.organizer = no_email
        without_organizer = final_meeting_ics(self.event, meeting)
        self.assertNotIn("ORGANIZER:", without_organizer.content)
