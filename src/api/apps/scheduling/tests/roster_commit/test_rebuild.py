import uuid
from datetime import timedelta

from django.utils import timezone

from apps.authn.models import EmailAuthChallenge
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.mail.services import enqueue_email_job
from apps.scheduling.models import (
    Event,
    EventInvitation,
    Participant,
    RosterBulkUpdateReceipt,
    TemporaryEventSession,
    UserEvent,
)
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class RebuildTests(RosterImportApiCase):
    def test_merge_preserves_existing_schedule_and_rebuild_replaces_roster(self):
        first = self.paste("name,email,weight\nPerson,person@example.com,1")
        self.assertEqual(self.commit(first.data["import"]["id"]).status_code, 201)
        participant = Participant.objects.get(event=self.event)
        participant.availability_inperson = [1, 0]
        participant.submitted = True
        participant.save(update_fields=["availability_inperson", "submitted", "updated_at"])

        second = self.paste("name,email,weight\nRenamed,person@example.com,0.2")
        merged = self.commit(second.data["import"]["id"])
        self.assertEqual(merged.status_code, 201)
        participant.refresh_from_db()
        self.assertEqual(participant.participant_name, "Renamed")
        self.assertEqual(participant.availability_inperson, [1, 0])
        self.assertTrue(participant.submitted)

        invitation = EventInvitation.objects.get(event=self.event)
        TemporaryEventSession.objects.create(
            member=participant.member,
            participant=participant,
            invitation=invitation,
            secret_hash="a" * 64,
            expires_at=timezone.now() + timedelta(days=1),
        )
        challenge = EmailAuthChallenge.objects.create(
            member=participant.member,
            purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS,
            target_email=participant.member.email,
            code_hash="challenge-hash",
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        challenge_job, _created = enqueue_email_job(
            idempotency_key="rebuild-auth-challenge",
            message_type=EmailMessageLog.MessageType.VERIFICATION,
            recipient=participant.member.email,
            subject="Temporary access",
            body="code",
            message_id="<rebuild-auth-challenge@releviz.local>",
            member=participant.member,
            auth_challenge=challenge,
        )
        invitation_job, _created = enqueue_email_job(
            idempotency_key="rebuild-pending-invitation",
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient=participant.member.email,
            subject="Invitation",
            body="invite",
            message_id="<rebuild-pending-invitation@releviz.local>",
            event=self.event,
            invitation=invitation,
        )
        stale_request = EmailDeliveryRequest.objects.create(
            event=self.event,
            requested_by=self.organizer,
            operation=EmailDeliveryRequest.Operation.INVITATION,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="a" * 64,
            recipient_count=1,
            created_job_count=1,
        )
        stale_request.jobs.add(invitation_job)
        cancellation_job, _created = enqueue_email_job(
            idempotency_key="final-cancellation:rebuild:1:person@example.com",
            message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION,
            recipient=participant.member.email,
            subject="Canceled",
            body="cancel",
            message_id="<rebuild-final-cancellation@releviz.local>",
            event=self.event,
        )
        cancellation_request = EmailDeliveryRequest.objects.create(
            event=self.event,
            requested_by=self.organizer,
            operation=EmailDeliveryRequest.Operation.FINAL_CANCELLATION,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="b" * 64,
            recipient_count=1,
            created_job_count=1,
        )
        cancellation_request.jobs.add(cancellation_job)
        stale_bulk_receipt = RosterBulkUpdateReceipt.objects.create(
            event=self.event,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="c" * 64,
            matched_count=1,
            updated_count=1,
            results_revision=self.event.results_revision,
        )
        replacement = self.paste("name,email\nReplacement,replacement@example.com")
        self.assertEqual(replacement.status_code, 201, replacement.data)
        import_id = replacement.data["import"]["id"]

        wrong_confirmation = self.commit(
            import_id,
            mode="rebuild",
            confirmation="WRONG",
        )
        self.assertEqual(wrong_confirmation.status_code, 400)

        processing_token = uuid.uuid4()
        invitation_job.status = EmailDeliveryJob.Status.PROCESSING
        invitation_job.attempt_count = 1
        invitation_job.locked_at = timezone.now()
        invitation_job.lock_token = processing_token
        invitation_job.save(
            update_fields=[
                "status",
                "attempt_count",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
        blocked = self.commit(
            import_id,
            mode="rebuild",
            confirmation=self.event.code,
        )
        self.assertEqual(blocked.status_code, 409)
        self.assertIn("in-progress email deliveries", blocked.data["error"])
        invitation_job.refresh_from_db()
        challenge.refresh_from_db()
        self.event.refresh_from_db()
        self.assertEqual(invitation_job.status, EmailDeliveryJob.Status.PROCESSING)
        self.assertEqual(invitation_job.lock_token, processing_token)
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.PENDING)
        self.assertEqual(self.event.status, Event.Status.ACTIVE)
        self.assertTrue(TemporaryEventSession.objects.filter(participant=participant).exists())
        self.assertTrue(Participant.objects.filter(pk=participant.pk).exists())

        invitation_job.status = EmailDeliveryJob.Status.RETRY
        invitation_job.locked_at = None
        invitation_job.lock_token = None
        invitation_job.save(
            update_fields=[
                "status",
                "locked_at",
                "lock_token",
                "updated_at",
            ]
        )
        rebuilt = self.commit(
            import_id,
            mode="rebuild",
            confirmation=self.event.code.lower(),
        )
        self.assertEqual(rebuilt.status_code, 201)
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, Event.Status.ACTIVE)
        self.assertIsNone(self.event.closed_at)
        self.assertEqual(
            list(self.event.participants.values_list("participant_name", flat=True)),
            ["Replacement"],
        )
        self.assertFalse(TemporaryEventSession.objects.exists())
        self.assertFalse(
            UserEvent.objects.filter(event=self.event, member=participant.member).exists()
        )
        challenge.refresh_from_db()
        challenge_job.refresh_from_db()
        invitation_job.refresh_from_db()
        cancellation_job.refresh_from_db()
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.EXPIRED)
        self.assertEqual(challenge_job.status, EmailDeliveryJob.Status.CANCELED)
        self.assertEqual(invitation_job.status, EmailDeliveryJob.Status.CANCELED)
        self.assertEqual(cancellation_job.status, EmailDeliveryJob.Status.PENDING)
        self.assertFalse(EmailDeliveryRequest.objects.filter(pk=stale_request.pk).exists())
        self.assertTrue(EmailDeliveryRequest.objects.filter(pk=cancellation_request.pk).exists())
        self.assertFalse(RosterBulkUpdateReceipt.objects.filter(pk=stale_bulk_receipt.pk).exists())
