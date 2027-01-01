import uuid
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command

from apps.mail.management.commands.dispatch_email_jobs import Command as EmailWorkerCommand
from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.management.commands.recompute_event_results import (
    Command as ResultWorkerCommand,
)
from apps.scheduling.models import (
    EventResultSnapshot,
    RosterImportBatch,
    RosterImportRow,
    ScheduleEditRecord,
)
from apps.scheduling.services.finalization import FinalizationError
from apps.scheduling.services.meeting_delivery.requests import ensure_final_delivery_request
from apps.scheduling.tests.api_delivery.scenarios import ScaleOperationEdgeCase


class WorkersTests(ScaleOperationEdgeCase):
    def test_final_delivery_request_rejects_idempotency_fingerprint_conflicts(self):
        key = uuid.uuid4()
        record = ensure_final_delivery_request(
            event=self.event,
            requested_by=self.organizer,
            operation=EmailDeliveryRequest.Operation.FINAL_CONFIRMATION,
            idempotency_key=key,
            request_fingerprint="a" * 64,
            jobs=[],
            created_job_count=0,
        )
        self.assertEqual(record.request_fingerprint, "a" * 64)
        with self.assertRaisesMessage(FinalizationError, "different details"):
            ensure_final_delivery_request(
                event=self.event,
                requested_by=self.organizer,
                operation=EmailDeliveryRequest.Operation.FINAL_CONFIRMATION,
                idempotency_key=key,
                request_fingerprint="b" * 64,
                jobs=[],
                created_job_count=0,
            )

    def test_worker_commands_watch_cleanup_and_new_model_strings(self):
        batch = RosterImportBatch.objects.create(
            event=self.event,
            created_by=self.organizer,
            source_type=RosterImportBatch.SourceType.PASTE,
            expires_at=self.event.created_at,
        )
        RosterImportRow.objects.create(
            batch=batch,
            worksheet="Paste",
            row_number=1,
            raw_values=["name", "email"],
        )
        cleanup_output = StringIO()
        call_command("cleanup_roster_imports", stdout=cleanup_output)
        self.assertIn("Expired 1", cleanup_output.getvalue())
        batch.refresh_from_db()
        self.assertEqual(batch.status, RosterImportBatch.Status.EXPIRED)

        result_command = ResultWorkerCommand()
        result_command._request_stop(None, None)
        self.assertTrue(result_command.stop_event.is_set())
        result_command.stop_event.clear()
        result_output = StringIO()
        result_command.stdout = result_output

        def stop_after_wait(_seconds):
            result_command.stop_event.set()

        with (
            patch(
                "apps.scheduling.management.commands.recompute_event_results.recompute_due_event_results",
                return_value={"attempted": 0, "published": 0, "failed": 0, "skipped": 0},
            ) as recompute,
            patch(
                "apps.scheduling.management.commands.recompute_event_results.signal.getsignal",
                return_value="old-handler",
            ),
            patch(
                "apps.scheduling.management.commands.recompute_event_results.signal.signal"
            ) as set_signal,
            patch.object(result_command.stop_event, "wait", side_effect=stop_after_wait),
        ):
            result_command.handle(
                limit=1,
                poll_interval=0.1,
                event_code="",
                watch=True,
                no_retry_failed=True,
            )
        recompute.assert_called_once_with(limit=1, retry_failed=False)
        self.assertEqual(set_signal.call_count, 4)
        self.assertIn("attempted=0", result_output.getvalue())

        once_command = ResultWorkerCommand()
        once_command.stdout = StringIO()
        with patch(
            "apps.scheduling.management.commands.recompute_event_results.recompute_due_event_results",
            return_value={"attempted": 0, "published": 0, "failed": 0, "skipped": 0},
        ) as recompute_once:
            once_command.handle(
                limit=1,
                poll_interval=0.1,
                event_code="",
                watch=False,
                no_retry_failed=False,
            )
        recompute_once.assert_called_once_with(limit=1, retry_failed=True)

        email_command = EmailWorkerCommand()
        email_command._request_stop(None, None)
        self.assertTrue(email_command.stop_event.is_set())

        snapshot = EventResultSnapshot.objects.create(event=self.event)
        edit = ScheduleEditRecord.objects.create(
            event=self.event,
            participant=self.participant,
            actor=self.organizer,
            source=ScheduleEditRecord.Source.ORGANIZER,
            action=ScheduleEditRecord.Action.DRAFT,
            participant_version=1,
        )
        self.assertIn(self.event.code, str(snapshot))
        self.assertIn(str(self.participant.pk), str(edit))
