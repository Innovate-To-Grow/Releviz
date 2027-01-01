from datetime import timedelta
from io import StringIO

from django.core.management import CommandError, call_command
from django.utils import timezone

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import Event, EventInvitation
from apps.scheduling.services.invitations import (
    mark_invitation_for_member,
    send_due_event_reminders,
)
from apps.scheduling.tests.invitations_service.fixtures import InvitationServiceCase


class DueRemindersTests(InvitationServiceCase):
    def test_due_reminder_command_and_member_status_updates(self):
        invitation = EventInvitation.objects.create(
            event=self.event,
            email="participant@example.com",
            member=self.participant,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        later = Event.objects.create(
            code="LATER",
            name="Later",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            response_deadline=timezone.now() + timedelta(days=4),
            reminder_hours_before=1,
        )
        EventInvitation.objects.create(
            event=later,
            email="later@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )

        self.assertEqual(send_due_event_reminders(window_minutes=20), 1)
        invitation.refresh_from_db()
        self.assertIsNone(invitation.reminder_sent_at)
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 1)
        invitation.refresh_from_db()
        self.assertIsNotNone(invitation.reminder_sent_at)

        mark_invitation_for_member(event=self.event, member=self.participant)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.JOINED)
        self.assertIsNotNone(invitation.accepted_at)
        self.assertIsNotNone(invitation.joined_at)
        mark_invitation_for_member(
            event=self.event,
            member=self.participant,
            draft_saved=True,
        )
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.DRAFT_SAVED)
        self.assertIsNotNone(invitation.draft_saved_at)
        mark_invitation_for_member(event=self.event, member=self.participant, submitted=True)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.SUBMITTED)
        self.assertIsNotNone(invitation.submitted_at)
        submitted_at = invitation.submitted_at
        mark_invitation_for_member(event=self.event, member=self.participant, submitted=True)
        invitation.refresh_from_db()
        self.assertEqual(invitation.submitted_at, submitted_at)

        no_email = create_member("no-email@example.com")
        ContactEmail.objects.filter(member=no_email).delete()
        no_email.email = ""
        mark_invitation_for_member(event=self.event, member=no_email)

        output = StringIO()
        call_command("send_due_event_reminders", "--window-minutes=20", stdout=output)
        self.assertIn("Queued 0 new reminder email job(s).", output.getvalue())
        with self.assertRaises(CommandError):
            call_command("send_due_event_reminders", "--window-minutes=0")
