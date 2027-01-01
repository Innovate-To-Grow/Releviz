import uuid
from datetime import timedelta

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import (
    Event,
    EventDeletionRecord,
    EventDuplicationRequest,
    EventInvitation,
    FinalMeeting,
    Participant,
    RosterImportBatch,
    RosterImportReceipt,
)
from apps.scheduling.tests.events_management.fixtures import EventManagementApiCase


class DeleteTests(EventManagementApiCase):
    def test_delete_is_confirmed_idempotent_and_safe_around_email_delivery(self):
        self.authenticate()
        event = self.event(code="DELETE01")
        participant = self.participant(event)
        invitation = self.invitation(event)
        active_job = self.delivery_job(
            event,
            status=EmailDeliveryJob.Status.PROCESSING,
            locked_at=timezone.now(),
        )
        message_log = EmailMessageLog.objects.create(
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient=self.other.email,
            subject="Invitation",
            status=EmailMessageLog.Status.SENT,
            event=event,
            invitation=invitation,
            delivery_job=active_job,
        )
        key = uuid.uuid4()
        payload = {
            "expectedVersion": event.version,
            "idempotencyKey": str(key),
            "confirmation": event.code,
        }

        self.assertEqual(self.client.delete("/events", {}, format="json").status_code, 400)
        self.assertEqual(
            self.client.delete(
                "/events?code=UNKNOWN",
                payload,
                format="json",
            ).status_code,
            404,
        )
        self.assertEqual(
            self.delete(
                event,
                {
                    "expectedVersion": event.version,
                    "idempotencyKey": "bad",
                    "confirmation": event.code,
                },
            ).status_code,
            400,
        )
        self.authenticate(self.other)
        self.assertEqual(self.delete(event, payload).status_code, 403)
        self.authenticate()
        self.assertEqual(
            self.delete(event, {**payload, "confirmation": "WRONG"}).status_code,
            400,
        )
        self.assertEqual(
            self.delete(event, {**payload, "expectedVersion": event.version + 1}).status_code,
            409,
        )

        busy = self.delete(event, payload)
        self.assertEqual(busy.status_code, 409)
        self.assertTrue(busy.data["retryable"])
        active_job.locked_at = None
        active_job.lock_token = None
        active_job.save(update_fields=["locked_at", "lock_token", "updated_at"])

        with (
            self.assertLogs("apps.scheduling.services.events.mutations", level="INFO") as logs,
            self.captureOnCommitCallbacks(execute=True),
        ):
            deleted = self.delete(event, payload)
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(deleted.data["idempotent"])
        self.assertIn("event_deleted", "\n".join(logs.output))
        self.assertFalse(Event.objects.filter(pk=event.pk).exists())
        self.assertFalse(Participant.objects.filter(pk=participant.pk).exists())
        self.assertFalse(EventInvitation.objects.filter(pk=invitation.pk).exists())
        self.assertFalse(EmailDeliveryJob.objects.filter(pk=active_job.pk).exists())
        self.assertFalse(EmailMessageLog.objects.filter(pk=message_log.pk).exists())

        record = EventDeletionRecord.objects.get(code=event.code)
        self.assertEqual(record.event_id, event.event_id)
        self.assertEqual(record.deleted_version, event.version)
        self.assertIn(event.code, str(record))

        replay = self.client.delete(
            f"/events?code={event.code}",
            payload,
            format="json",
        )
        self.assertEqual(replay.status_code, 200)
        self.assertTrue(replay.data["idempotent"])
        changed_replay = self.client.delete(
            f"/events?code={event.code}",
            {**payload, "confirmation": "DIFFERENT"},
            format="json",
        )
        self.assertEqual(changed_replay.status_code, 404)

        collision_key = uuid.uuid4()
        EventDeletionRecord.objects.create(
            event_id=uuid.uuid4(),
            code="OLDDELETE",
            organizer=self.organizer,
            idempotency_key=collision_key,
            request_fingerprint="a" * 64,
            deleted_version=1,
        )
        collision_event = self.event(code="NEWDELETE")
        collision = self.delete(
            collision_event,
            {
                "expectedVersion": collision_event.version,
                "idempotencyKey": str(collision_key),
                "confirmation": collision_event.code,
            },
        )
        self.assertEqual(collision.status_code, 409)

    def test_delete_succeeds_for_an_event_with_committed_roster_imports(self):
        self.authenticate()
        event = self.event(code="DELETE02")
        participant = self.participant(event)
        invitation = self.invitation(event)
        meeting = self.final_meeting(event)
        batch = RosterImportBatch.objects.create(
            event=event,
            created_by=self.organizer,
            source_type=RosterImportBatch.SourceType.CSV,
            status=RosterImportBatch.Status.COMMITTED,
            expires_at=timezone.now() + timedelta(hours=1),
        )
        receipt = RosterImportReceipt.objects.create(
            event=event,
            batch=batch,
            committed_by=self.organizer,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="f" * 64,
            mode=RosterImportReceipt.Mode.MERGE,
            results_revision=1,
        )
        duplication_request = EventDuplicationRequest.objects.create(
            source_event=event,
            requested_by=self.organizer,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="d" * 64,
            source_version=event.version,
        )

        deleted = self.delete(
            event,
            {
                "expectedVersion": event.version,
                "idempotencyKey": str(uuid.uuid4()),
                "confirmation": event.code,
            },
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(deleted.data["idempotent"])
        self.assertFalse(Event.objects.filter(pk=event.pk).exists())
        self.assertFalse(RosterImportBatch.objects.filter(pk=batch.pk).exists())
        self.assertFalse(RosterImportReceipt.objects.filter(pk=receipt.pk).exists())
        self.assertFalse(Participant.objects.filter(pk=participant.pk).exists())
        self.assertFalse(EventInvitation.objects.filter(pk=invitation.pk).exists())
        self.assertFalse(FinalMeeting.objects.filter(pk=meeting.pk).exists())
        self.assertFalse(EventDuplicationRequest.objects.filter(pk=duplication_request.pk).exists())
        self.assertTrue(EventDeletionRecord.objects.filter(code=event.code).exists())
