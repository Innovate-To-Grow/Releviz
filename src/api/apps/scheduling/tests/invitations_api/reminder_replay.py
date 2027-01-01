import uuid
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import dispatch_email_job
from apps.scheduling.models import EventInvitation


def assert_reminder_replay_and_failure(case):
    key = uuid.uuid4()
    case.authenticate(case.participant)
    case.assertEqual(
        case.client.post(
            case.reminder_url(),
            {"idempotencyKey": str(key)},
            format="json",
        ).status_code,
        403,
    )
    case.assertEqual(
        case.client.post(
            "/events/reminders",
            {"idempotencyKey": str(key)},
            format="json",
        ).status_code,
        400,
    )
    case.assertEqual(
        case.client.post(
            "/events/reminders?code=NOPE",
            {"idempotencyKey": str(key)},
            format="json",
        ).status_code,
        404,
    )

    case.authenticate(case.organizer)
    missing_key = case.client.post(case.reminder_url(), {}, format="json")
    case.assertEqual(missing_key.status_code, 400)
    reminder = case.client.post(
        case.reminder_url(),
        {"idempotencyKey": str(key)},
        format="json",
    )
    case.assertEqual(reminder.status_code, 202)
    case.assertEqual(reminder.data["sent"], 0)
    case.assertEqual(reminder.data["recipientCount"], 0)

    pending = EventInvitation.objects.create(
        event=case.event,
        email="pending@example.com",
        invited_by=case.organizer,
        first_sent_at=timezone.now(),
    )
    second_key = uuid.uuid4()
    reminder = case.client.post(
        case.reminder_url(),
        {"idempotencyKey": str(second_key)},
        format="json",
    )
    case.assertEqual(reminder.status_code, 202)
    case.assertEqual(reminder.data["sent"], 0)
    case.assertEqual(reminder.data["delivery"]["pending"], 1)
    case.assertEqual(reminder.data["enqueued"], 1)
    pending.refresh_from_db()
    case.assertIsNone(pending.reminder_sent_at)

    replay = case.client.post(
        case.reminder_url(),
        {"idempotencyKey": str(second_key)},
        format="json",
    )
    case.assertEqual(replay.status_code, 202)
    case.assertTrue(replay.data["idempotent"])
    case.assertEqual(len(mail.outbox), 0)

    deduplicated = case.client.post(
        case.reminder_url(),
        {"idempotencyKey": str(uuid.uuid4())},
        format="json",
    )
    case.assertEqual(deduplicated.data["enqueued"], 0)
    case.assertEqual(deduplicated.data["deduplicated"], 1)
    case.assertEqual(len(mail.outbox), 0)

    failed_invitation = EventInvitation.objects.create(
        event=case.event,
        email="failed@example.com",
        invited_by=case.organizer,
        first_sent_at=timezone.now(),
    )
    failed = case.client.post(
        case.reminder_url(),
        {"idempotencyKey": str(uuid.uuid4())},
        format="json",
    )
    case.assertEqual(failed.status_code, 202)
    case.assertEqual(failed.data["delivery"]["pending"], 2)
    failed_job = EmailDeliveryJob.objects.filter(
        recipient="failed@example.com",
        message_type=EmailMessageLog.MessageType.REMINDER,
    ).get()
    with patch(
        "apps.mail.messages.transport.EmailMultiAlternatives.send",
        side_effect=TimeoutError("provider timeout"),
    ):
        dispatch_email_job(failed_job.pk)
    failed_job.refresh_from_db()
    case.assertEqual(failed_job.status, EmailDeliveryJob.Status.UNCERTAIN)
    failed_invitation.refresh_from_db()
    case.assertIsNone(failed_invitation.reminder_sent_at)

    case.event.response_deadline += timedelta(days=1)
    case.event.save(update_fields=["response_deadline", "updated_at"])
    conflict = case.client.post(
        case.reminder_url(),
        {"idempotencyKey": str(second_key)},
        format="json",
    )
    case.assertEqual(conflict.status_code, 409)
