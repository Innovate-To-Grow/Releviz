import uuid
from datetime import timedelta
from types import SimpleNamespace

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.endpoints.delivery.eligibility import (
    _calendar_job_sequence,
    _retryable_job_ids,
)
from apps.scheduling.models import FinalMeeting
from apps.scheduling.tests.api_delivery.scenarios import ScaleOperationEdgeCase


class DeliveryTests(ScaleOperationEdgeCase):
    def test_legacy_launch_route_is_removed_for_all_request_shapes(self):
        for path, payload in (
            ("/events/launch", {}),
            (f"/events/launch?code={self.event.code}", {"idempotencyKey": "bad"}),
            ("/events/launch?code=MISSING", {"idempotencyKey": str(uuid.uuid4())}),
        ):
            with self.subTest(path=path):
                self.assertEqual(self.client.post(path, payload, format="json").status_code, 404)

    def test_delivery_request_privacy_missing_and_noop_retry(self):
        missing = 9_999_999
        self.assertEqual(self.client.get(f"/events/delivery-requests/{missing}").status_code, 404)
        self.assertEqual(
            self.client.post(f"/events/delivery-requests/{missing}", {}, format="json").status_code,
            404,
        )
        delivery = EmailDeliveryRequest.objects.create(
            event=self.event,
            requested_by=self.organizer,
            operation=EmailDeliveryRequest.Operation.INVITATION,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="f" * 64,
        )
        self.authenticate(self.outsider)
        self.assertEqual(
            self.client.get(f"/events/delivery-requests/{delivery.pk}").status_code, 404
        )
        self.assertEqual(
            self.client.post(
                f"/events/delivery-requests/{delivery.pk}", {}, format="json"
            ).status_code,
            404,
        )
        self.authenticate(self.organizer)
        retried = self.client.post(f"/events/delivery-requests/{delivery.pk}", {}, format="json")
        self.assertEqual(retried.status_code, 202)
        self.assertEqual(retried.data["retried"], 0)

    def test_calendar_delivery_retry_classifies_current_and_obsolete_jobs(self):
        def delivery_job(key, message_type):
            return EmailDeliveryJob.objects.create(
                idempotency_key=key,
                message_type=message_type,
                recipient=f"{uuid.uuid4()}@example.com",
                subject="Calendar update",
                body="Calendar update",
                message_id=f"<{uuid.uuid4()}@releviz.local>",
                event=self.event,
                status=EmailDeliveryJob.Status.PERMANENT_FAILURE,
            )

        missing_meeting_job = delivery_job(
            f"final-confirmation:{self.event.event_id}:0:missing@example.com",
            EmailMessageLog.MessageType.FINAL_CONFIRMATION,
        )
        confirmation_request = SimpleNamespace(
            operation=EmailDeliveryRequest.Operation.FINAL_CONFIRMATION
        )
        self.assertEqual(
            _retryable_job_ids(
                event=self.event,
                delivery_request=confirmation_request,
                jobs=[missing_meeting_job],
                lock=True,
            ),
            ([], [missing_meeting_job.pk]),
        )

        now = timezone.now()
        meeting = FinalMeeting.objects.create(
            event=self.event,
            starts_at=now,
            ends_at=now + timedelta(minutes=30),
            timezone="UTC",
            channel="virtual",
            location="https://example.com/meeting",
            calendar_uid=f"retry-{self.event.event_id}@releviz.local",
            calendar_sequence=2,
            confirmed_by=self.organizer,
            confirmed_at=now,
        )
        current = delivery_job(
            f"final-confirmation:{self.event.event_id}:2:current@example.com",
            EmailMessageLog.MessageType.FINAL_CONFIRMATION,
        )
        stale_sequence = delivery_job(
            f"final-confirmation:{self.event.event_id}:1:stale@example.com",
            EmailMessageLog.MessageType.FINAL_CONFIRMATION,
        )
        malformed = delivery_job(
            "final-confirmation:malformed",
            EmailMessageLog.MessageType.FINAL_CONFIRMATION,
        )
        nonnumeric = delivery_job(
            f"final-confirmation:{self.event.event_id}:not-a-number:bad@example.com",
            EmailMessageLog.MessageType.FINAL_CONFIRMATION,
        )
        wrong_type = delivery_job(
            f"final-confirmation:{self.event.event_id}:2:wrong-type@example.com",
            EmailMessageLog.MessageType.FINAL_CANCELLATION,
        )
        eligible, obsolete = _retryable_job_ids(
            event=self.event,
            delivery_request=confirmation_request,
            jobs=[current, stale_sequence, malformed, nonnumeric, wrong_type],
            lock=True,
        )
        self.assertEqual(eligible, [current.pk])
        self.assertEqual(
            obsolete,
            [stale_sequence.pk, malformed.pk, nonnumeric.pk, wrong_type.pk],
        )
        self.assertIsNone(
            _calendar_job_sequence(
                current,
                prefix="final-cancellation",
                event=self.event,
            )
        )

        meeting.active = False
        meeting.calendar_sequence = 3
        meeting.canceled_at = now
        meeting.save(update_fields=["active", "calendar_sequence", "canceled_at", "updated_at"])
        cancellation = delivery_job(
            f"final-cancellation:{self.event.event_id}:3:current@example.com",
            EmailMessageLog.MessageType.FINAL_CANCELLATION,
        )
        eligible, obsolete = _retryable_job_ids(
            event=self.event,
            delivery_request=SimpleNamespace(
                operation=EmailDeliveryRequest.Operation.FINAL_CANCELLATION
            ),
            jobs=[cancellation],
            lock=True,
        )
        self.assertEqual(eligible, [cancellation.pk])
        self.assertEqual(obsolete, [])
