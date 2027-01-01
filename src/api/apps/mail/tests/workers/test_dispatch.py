from io import StringIO
from threading import Event as StopEvent
from unittest.mock import patch

from django.core.management import CommandError, call_command

from apps.mail.models import EmailDeliveryJob
from apps.mail.services import dispatch_due_email_jobs
from apps.mail.services.workers import _DispatchRateLimiter
from apps.mail.tests.delivery.fixtures import EmailDeliveryJobCase


class DispatchTests(EmailDeliveryJobCase):
    def test_dispatch_command_validates_limit_and_processes_restart_pending_job(self):
        self.enqueue(recipient="restart@example.com")
        output = StringIO()
        call_command("dispatch_email_jobs", "--limit=10", stdout=output)
        self.assertIn("attempted=1 sent=1", output.getvalue())
        with self.assertRaises(CommandError):
            call_command("dispatch_email_jobs", "--limit=0")
        with self.assertRaises(CommandError):
            call_command("dispatch_email_jobs", "--limit=1001")

    def test_dispatch_supports_concurrency_rate_limiting_and_graceful_watch_stop(self):
        for position in range(3):
            self.enqueue(recipient=f"parallel-{position}@example.com")
        with (
            patch(
                "apps.mail.services.workers.dispatch_email_job",
                return_value={"attempted": True, "status": EmailDeliveryJob.Status.SENT},
            ) as dispatch,
            patch.object(_DispatchRateLimiter, "wait", return_value=True) as wait,
        ):
            summary = dispatch_due_email_jobs(
                limit=10,
                concurrency=2,
                rate_limit_per_second=20,
            )
        self.assertEqual(summary["attempted"], 3)
        self.assertEqual(summary["sent"], 3)
        self.assertEqual(dispatch.call_count, 3)
        self.assertEqual(wait.call_count, 3)

        with self.assertRaisesMessage(ValueError, "concurrency"):
            dispatch_due_email_jobs(concurrency=0)
        with self.assertRaisesMessage(ValueError, "rate_limit_per_second"):
            dispatch_due_email_jobs(rate_limit_per_second=0)

        stop_event = StopEvent()
        stop_event.set()
        self.assertFalse(_DispatchRateLimiter(None).wait(stop_event))
        self.assertFalse(_DispatchRateLimiter(2).wait(stop_event))
        stopped = dispatch_due_email_jobs(limit=10, stop_event=stop_event)
        self.assertEqual(stopped["attempted"], 0)
        with (
            patch("apps.mail.services.workers.time.monotonic", side_effect=[5.0, 5.0]),
            patch("apps.mail.services.workers.time.sleep") as sleep,
        ):
            limiter = _DispatchRateLimiter(2)
            self.assertTrue(limiter.wait())
            self.assertTrue(limiter.wait())
        sleep.assert_called_once_with(0.5)

        command_summary = {
            "attempted": 0,
            "sent": 0,
            "retry": 0,
            "permanentFailure": 0,
            "uncertain": 0,
            "canceled": 0,
        }

        def stop_after_batch(**kwargs):
            kwargs["stop_event"].set()
            return command_summary

        output = StringIO()
        with patch(
            "apps.mail.management.commands.dispatch_email_jobs.dispatch_due_email_jobs",
            side_effect=stop_after_batch,
        ):
            call_command(
                "dispatch_email_jobs",
                "--watch",
                "--poll-interval=0.1",
                "--concurrency=2",
                "--rate-limit=20",
                stdout=output,
            )
        self.assertIn("attempted=0", output.getvalue())

        for argument in ("--concurrency=0", "--concurrency=65", "--rate-limit=-1"):
            with self.subTest(argument=argument), self.assertRaises(CommandError):
                call_command("dispatch_email_jobs", argument)
        with self.assertRaises(CommandError):
            call_command("dispatch_email_jobs", "--poll-interval=0")
