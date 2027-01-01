from datetime import timedelta
from types import SimpleNamespace

from django.test import override_settings
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import Event, FinalMeeting
from apps.scheduling.services.finalization import final_cancellation_recipients
from apps.scheduling.tests.finalization_email.fixtures import (
    FRONTEND,
    SENDER,
    FinalEmailPreviewCase,
)


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL=SENDER)
class ReactivationPreviewTests(FinalEmailPreviewCase):
    def test_reactivation_preview_names_the_cancellations_the_reopen_sends(self):
        self.confirm()
        statuses = {
            "pat@example.com": EmailDeliveryJob.Status.SENT,
            "zed@example.com": EmailDeliveryJob.Status.PROCESSING,
        }
        for recipient, status in statuses.items():
            EmailDeliveryJob.objects.filter(recipient=recipient).update(status=status)
        # A third confirmation still waiting to go out is canceled, not followed up.
        waiting = self.person("wes")
        EmailDeliveryJob.objects.create(
            idempotency_key=f"final-confirmation:{self.event.event_id}:0:wes",
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION,
            recipient=waiting.email,
            subject="Confirmed",
            body="Confirmed",
            message_id="<wes@releviz.local>",
            event=self.event,
        )
        deadline = (timezone.now() + timedelta(days=3)).isoformat()
        before = self.stored()

        response = self.lifecycle_preview({"status": "active", "responseDeadline": deadline})

        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("no-store", response["Cache-Control"])
        self.assertEqual(self.stored(), before)
        self.assertTrue(FinalMeeting.objects.get(event=self.event).active)
        cancellation = response.data["cancellation"]
        self.assertEqual(cancellation["recipientCount"], 2)
        self.assertEqual(cancellation["sample"], {"name": "Pat Roster", "email": "pat@example.com"})
        email = cancellation["email"]
        self.assertEqual(email["to"], "Pat Roster <pat@example.com>")
        self.assertEqual(email["subject"], "Scheduling reopened: Final preview")
        self.assertEqual(email["attachments"], ["releviz-FINPREV1-final.ics"])
        self.assertIn("Scheduling for Final preview has reopened.", email["text"])

        reopened = self.client.put(
            f"/events/lifecycle?code={self.event.code}",
            {
                "status": "active",
                "expectedVersion": self.event.version,
                "responseDeadline": deadline,
            },
            format="json",
        )
        self.assertEqual(reopened.status_code, 202, reopened.data)
        sent = EmailDeliveryJob.objects.filter(
            message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION
        ).order_by("recipient")
        self.assertEqual(
            list(sent.values_list("recipient", flat=True)),
            ["pat@example.com", "zed@example.com"],
        )
        self.assertEqual(reopened.data["cancellationEnqueued"], cancellation["recipientCount"])
        first = sent.first()
        self.assertEqual(email["subject"], first.subject)
        self.assertEqual(email["text"], first.body)
        self.assertEqual(email["html"], first.html_body)

        # Once reopened there is no confirmed meeting left to cancel.
        self.event.refresh_from_db()
        for status in ("active", "closed"):
            with self.subTest(status=status):
                again = self.lifecycle_preview({"status": status})
                self.assertEqual(again.status_code, 200, again.data)
                self.assertEqual(
                    again.data["cancellation"],
                    {"recipientCount": 0, "email": None, "sample": None},
                )

    def test_reopening_a_closed_event_without_a_meeting_cancels_nothing(self):
        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])
        response = self.lifecycle_preview({"status": "active", "responseDeadline": None})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(
            response.data["cancellation"], {"recipientCount": 0, "email": None, "sample": None}
        )

    def test_reactivation_preview_refuses_what_the_change_would_refuse(self):
        self.assertEqual(
            self.client.post("/events/lifecycle/preview", {}, format="json").status_code, 400
        )
        self.assertEqual(
            self.lifecycle_preview({"status": "active"}, code="MISSING").status_code, 404
        )
        self.authenticate(self.other)
        denied = self.lifecycle_preview({"status": "active"})
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied.data["error"], "Only the organizer can change event lifecycle")
        self.authenticate(self.organizer)

        malformed = self.lifecycle_preview({"status": "active", "responseDeadline": "soon"})
        self.assertEqual(malformed.status_code, 400)
        self.assertEqual(malformed.data["error"], "responseDeadline must be an ISO datetime")

        self.confirm()
        past = (timezone.now() - timedelta(hours=1)).replace(tzinfo=None).isoformat()
        for payload, message in (
            ({"status": "finalized"}, "Confirm a final meeting time to finalize the event."),
            ({"status": "closed"}, "Cannot transition an event from finalized to closed."),
            ({"status": "paused"}, "Invalid event status."),
            (
                {"status": "active", "responseDeadline": past},
                "An active event must have a future response deadline.",
            ),
        ):
            with self.subTest(payload=payload):
                response = self.lifecycle_preview(payload)
                self.assertEqual(response.status_code, 409, response.data)
                self.assertEqual(response.data["error"], message)

    def test_cancellation_recipients_are_the_confirmations_that_may_have_arrived(self):
        statuses = EmailDeliveryJob.Status
        jobs = [
            SimpleNamespace(recipient=f"{status}@example.com", status=status)
            for status in statuses.values
        ] + [SimpleNamespace(recipient="sent@example.com", status=statuses.SENT)]
        self.assertEqual(
            final_cancellation_recipients(jobs),
            [f"{statuses.PROCESSING}@example.com", f"{statuses.SENT}@example.com"],
        )
