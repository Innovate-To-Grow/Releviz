from unittest.mock import patch

from django.core import mail
from django.test import TestCase, override_settings

from apps.mail.messages.terminal_output import print_email_to_terminal
from apps.mail.models import EmailMessageLog
from apps.mail.services import EmailAttachment, EmailDeliveryError, frontend_url, send_email_message


class DeliveryTests(TestCase):
    def test_frontend_url_and_django_backend_delivery_with_logs(self):
        with override_settings(FRONTEND_URL="", BACKEND_URL=""):
            self.assertEqual(frontend_url("/event", code="A B"), "/event?code=A+B")
        with override_settings(FRONTEND_URL="https://app.example.com/"):
            self.assertEqual(
                frontend_url("/event", code="ABC123"),
                "https://app.example.com/event?code=ABC123",
            )

        attachment = EmailAttachment("availability.ics", "BEGIN:VCALENDAR", "text/calendar")
        send_email_message(
            subject="Hello",
            body="Plain body",
            html_body="<p>Plain body</p>",
            recipients=[" User@Example.com "],
            message_type=EmailMessageLog.MessageType.TEST,
            attachments=[attachment],
        )
        self.assertEqual(mail.outbox[0].to, ["user@example.com"])
        self.assertEqual(mail.outbox[0].attachments[0][0], "availability.ics")
        log = EmailMessageLog.objects.get()
        self.assertEqual(str(log), "test to user@example.com [sent]")

        with self.assertRaisesMessage(EmailDeliveryError, "At least one recipient"):
            send_email_message(
                subject="No one",
                body="Body",
                recipients=[" "],
                message_type=EmailMessageLog.MessageType.TEST,
            )

    @override_settings(PRINT_EMAILS_TO_TERMINAL=True, USE_SES_EMAIL_PROVIDER=True)
    def test_terminal_print_mode_prints_and_skips_delivery(self):
        with patch("apps.mail.messages.terminal_output.print") as print_mock:
            provider_message_id = send_email_message(
                subject="Hello terminal",
                body="Plain body",
                html_body="<p>Plain body</p>",
                recipients=["dev@example.com"],
                message_type=EmailMessageLog.MessageType.TEST,
                attachments=[EmailAttachment("cal.ics", "BEGIN:VCALENDAR", "text/calendar")],
            )

        self.assertEqual(provider_message_id, "terminal")
        self.assertEqual(len(mail.outbox), 0)
        rendered = "\n".join(call.args[0] for call in print_mock.call_args_list)
        self.assertIn("Hello terminal", rendered)
        self.assertIn("dev@example.com", rendered)
        self.assertIn("Plain body", rendered)
        self.assertIn("<p>Plain body</p>", rendered)
        self.assertIn("cal.ics", rendered)
        log = EmailMessageLog.objects.get()
        self.assertEqual(log.status, EmailMessageLog.Status.SENT)
        self.assertEqual(log.provider_message_id, "terminal")

    def test_terminal_output_supports_reply_to_without_message_bodies(self):
        with patch("apps.mail.messages.terminal_output.print") as print_mock:
            print_email_to_terminal(
                subject="Metadata only",
                from_email="sender@example.com",
                recipients=["recipient@example.com"],
                reply_to="reply@example.com",
                message_id="message-123",
            )

        rendered = "\n".join(call.args[0] for call in print_mock.call_args_list)
        self.assertIn("Reply-To: reply@example.com", rendered)
        self.assertIn("Message-ID: message-123", rendered)
        self.assertNotIn("HTML alternative:", rendered)

    def test_delivery_failures_are_logged(self):
        with patch("apps.mail.messages.transport.EmailMultiAlternatives.send", return_value=0):
            with self.assertRaisesMessage(EmailDeliveryError, "did not send"):
                send_email_message(
                    subject="Zero",
                    body="Body",
                    recipients=["zero@example.com"],
                    message_type=EmailMessageLog.MessageType.TEST,
                )
        self.assertEqual(
            EmailMessageLog.objects.get(recipient="zero@example.com").status,
            EmailMessageLog.Status.FAILED,
        )

        with patch(
            "apps.mail.messages.transport.EmailMultiAlternatives.send",
            side_effect=RuntimeError("smtp down"),
        ):
            with self.assertRaisesMessage(EmailDeliveryError, "smtp down"):
                send_email_message(
                    subject="Crash",
                    body="Body",
                    recipients=["crash@example.com"],
                    message_type=EmailMessageLog.MessageType.TEST,
                )
        self.assertEqual(
            EmailMessageLog.objects.get(recipient="crash@example.com").error,
            "smtp down",
        )
