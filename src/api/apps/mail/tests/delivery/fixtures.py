import uuid

from django.test import TestCase

from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailMessageLog
from apps.mail.services import EmailAttachment, enqueue_email_job
from apps.scheduling.models import Event


class EmailDeliveryJobCase(TestCase):
    def setUp(self):
        organizer = create_member("job-organizer@example.com")
        self.event = Event.objects.create(
            code="EMAILJOB",
            name="Email Jobs",
            organizer=organizer,
        )

    def enqueue(
        self,
        *,
        key=None,
        recipient="recipient@example.com",
        max_attempts=5,
        body="Body",
        invitation=None,
    ):
        job_key = key or f"job-{uuid.uuid4()}"
        return enqueue_email_job(
            idempotency_key=job_key,
            message_type=EmailMessageLog.MessageType.FINAL_CONFIRMATION,
            recipient=recipient,
            subject="Subject\r\nInjected",
            body=body,
            html_body="<p>Body</p>",
            attachments=[EmailAttachment("meeting.ics", "BEGIN:VCALENDAR", "text/calendar")],
            message_id=f"<{job_key}@releviz.local>",
            event=self.event,
            invitation=invitation,
            max_attempts=max_attempts,
        )
