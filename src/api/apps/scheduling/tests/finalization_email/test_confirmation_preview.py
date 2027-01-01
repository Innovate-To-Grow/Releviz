from django.test import override_settings

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.finalization_email.fixtures import (
    FRONTEND,
    SENDER,
    FinalEmailPreviewCase,
)


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL=SENDER)
class ConfirmationPreviewTests(FinalEmailPreviewCase):
    def test_finalization_preview_shows_the_confirmation_without_finalizing(self):
        before = self.stored()
        preview = self.finalization_preview()
        self.assertEqual(self.stored(), before)

        self.assertEqual(preview["recipientCount"], 2)
        self.assertEqual(preview["sample"], {"name": "Pat Roster", "email": "pat@example.com"})
        self.assertEqual(preview["attendance"]["availableParticipantTotal"], 2)
        email = preview["email"]
        self.assertEqual(email["from"], SENDER)
        self.assertEqual(email["to"], "Pat Roster <pat@example.com>")
        self.assertEqual(email["subject"], "Confirmed: Final preview")
        self.assertEqual(email["attachments"], ["releviz-FINPREV1-final.ics"])
        # The proposed time as recipients read it, with the event's location
        # standing in for a blank one.
        self.assertIn("When: Monday, July 20, 2026, 9:00 AM to 11:00 AM UTC\n", email["text"])
        self.assertIn("Method: In person\n", email["text"])
        self.assertIn("Location: Main Room\n", email["text"])
        self.assertIn("Meeting confirmed", email["html"])

        self.confirm()
        job = EmailDeliveryJob.objects.get(
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION,
            recipient="pat@example.com",
        )
        self.assertEqual(email["subject"], job.subject)
        self.assertEqual(email["text"], job.body)
        self.assertEqual(email["html"], job.html_body)
        self.assertEqual(
            EmailDeliveryJob.objects.filter(
                message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION
            ).count(),
            preview["recipientCount"],
        )

    def test_finalization_preview_without_invited_people_has_no_email(self):
        EventInvitation.objects.update(first_sent_at=None)
        preview = self.finalization_preview()
        self.assertEqual(preview["recipientCount"], 0)
        self.assertIsNone(preview["email"])
        self.assertIsNone(preview["sample"])
