import uuid
from datetime import timedelta

from django.core import mail
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.services.invitations import (
    enqueue_manual_reminders,
    resolve_invited_member,
    send_event_reminders,
    upsert_and_send_invitations,
)
from apps.scheduling.tests.invitations_service.fixtures import InvitationServiceCase


class ReminderJobsTests(InvitationServiceCase):
    def test_sending_preserves_existing_pending_full_member_binding(self):
        pending = create_member(
            "pending-full@example.com",
            "Pending",
            "Full",
            is_active=False,
            contact_verified=False,
        )
        participant = Participant.objects.create(
            event=self.event,
            member=pending,
            participant_name="Pending Full",
        )
        existing_invitation = EventInvitation.objects.create(
            event=self.event,
            email="pending-full@example.com",
            member=pending,
            invited_by=self.organizer,
        )
        self.assertEqual(participant.member_id, pending.pk)
        self.assertEqual(existing_invitation.member_id, pending.pk)
        self.assertIsNone(resolve_invited_member("pending-full@example.com"))

        result = upsert_and_send_invitations(
            event=self.event,
            emails=["pending-full@example.com"],
            invited_by=self.organizer,
            idempotency_key=uuid.uuid4(),
        )

        invitation = result["invitations"][0]
        self.assertEqual(invitation.member_id, pending.pk)
        self.assertEqual(result["jobs"][0].recipient, "pending-full@example.com")

    def test_reminder_jobs_deduplicate_retries_and_new_deadline_cycles(self):
        for email in ["participant@example.com", "manual@example.com"]:
            EventInvitation.objects.create(
                event=self.event,
                email=email,
                invited_by=self.organizer,
                first_sent_at=timezone.now(),
            )

        self.assertEqual(send_event_reminders(self.event, force=False), 2)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(send_event_reminders(self.event, force=True), 0)
        dispatch_due_email_jobs(limit=10)
        self.assertEqual(
            mail.outbox[-1].subject,
            "Reminder: share your availability for Plan; Comma, Back\\slash New",
        )
        reminder_html = mail.outbox[-1].alternatives[0].content
        self.assertIn("Availability reminder", reminder_html)
        self.assertIn("Share your availability", reminder_html)
        self.assertTrue(
            all(
                invitation.reminder_sent_at
                for invitation in EventInvitation.objects.filter(event=self.event)
            )
        )
        self.assertEqual(send_event_reminders(self.event, force=False), 0)
        self.assertEqual(send_event_reminders(self.event, force=True), 0)

        self.event.response_deadline += timedelta(days=1)
        self.event.save(update_fields=["response_deadline", "updated_at"])
        self.assertEqual(send_event_reminders(self.event, force=True), 2)

        self.event.reminders_enabled = False
        self.event.save(update_fields=["reminders_enabled", "updated_at"])
        self.assertEqual(send_event_reminders(self.event, force=True), 0)

        no_deadline = Event.objects.create(
            code="NODEADLINE",
            name="No deadline",
            organizer=self.organizer,
            response_deadline=None,
        )
        EventInvitation.objects.create(
            event=no_deadline,
            email="no-deadline@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        result = enqueue_manual_reminders(
            event=no_deadline,
            requested_by=self.organizer,
            idempotency_key=uuid.uuid4(),
        )
        self.assertEqual(result["createdJobCount"], 1)
        self.assertEqual(result["jobs"][0].attachments, [])

    def test_unsent_managed_invitation_is_not_selected_for_reminders(self):
        invitation = EventInvitation.objects.create(
            event=self.event,
            email="managed-unsent@example.com",
            invited_by=self.organizer,
        )

        self.assertEqual(send_event_reminders(self.event), 0)
        manual = enqueue_manual_reminders(
            event=self.event,
            requested_by=self.organizer,
            idempotency_key=uuid.uuid4(),
        )
        self.assertEqual(manual["request"].recipient_count, 0)
        self.assertEqual(manual["createdJobCount"], 0)
        self.assertFalse(EmailDeliveryJob.objects.filter(invitation=invitation).exists())

        invitation.first_sent_at = timezone.now()
        invitation.last_sent_at = invitation.first_sent_at
        invitation.save(update_fields=["first_sent_at", "last_sent_at", "updated_at"])
        self.assertEqual(send_event_reminders(self.event), 1)
