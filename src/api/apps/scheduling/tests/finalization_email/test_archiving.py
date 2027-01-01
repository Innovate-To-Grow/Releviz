from apps.mail.models import EmailDeliveryJob, EmailMessageLog

from .fixtures import FinalEmailPreviewCase


class ArchivingTests(FinalEmailPreviewCase):
    def test_archiving_a_finalized_event_keeps_its_meeting_until_it_is_reopened(self):
        self.confirm()
        EmailDeliveryJob.objects.filter(
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION
        ).update(status=EmailDeliveryJob.Status.SENT)

        archived = self.client.put(
            f"/events/lifecycle?code={self.event.code}",
            {"status": "archived", "expectedVersion": self.event.version},
            format="json",
        )

        self.assertEqual(archived.status_code, 200, archived.data)
        self.assertEqual(archived.data["event"]["status"], "archived")
        self.assertEqual(archived.data["cancellationEnqueued"], 0)
        self.assertTrue(archived.data["event"]["finalMeeting"]["active"])
        self.assertFalse(
            EmailDeliveryJob.objects.filter(
                message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION
            ).exists()
        )

        # The meeting still stands, so reopening the archived event is
        # previewed and cancelled exactly like reopening a finalized one.
        self.event.refresh_from_db()
        preview = self.lifecycle_preview({"status": "active"})
        self.assertEqual(preview.data["cancellation"]["recipientCount"], 2)
        reopened = self.client.put(
            f"/events/lifecycle?code={self.event.code}",
            {"status": "active", "expectedVersion": self.event.version},
            format="json",
        )
        self.assertEqual(reopened.status_code, 202, reopened.data)
        self.assertEqual(reopened.data["cancellationEnqueued"], 2)
        self.assertIsNone(reopened.data["event"]["finalMeeting"])
