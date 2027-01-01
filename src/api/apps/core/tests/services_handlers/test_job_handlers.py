from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from apps.core.services.aws.provider_outcomes import (
    PROVIDER_OUTCOME_PERMANENT,
    PROVIDER_OUTCOME_TRANSIENT,
    PROVIDER_OUTCOME_UNCERTAIN,
    ProviderDeliveryError,
)
from apps.core.services.background_jobs import handlers
from apps.core.services.background_jobs.handlers import (
    JobClaimLost,
    PermanentJobError,
    TransientJobError,
    UncertainJobError,
)


class BackgroundJobHandlerTests(SimpleTestCase):
    def test_provider_errors_map_to_worker_error_types(self):
        cases = (
            (PROVIDER_OUTCOME_TRANSIENT, TransientJobError),
            (PROVIDER_OUTCOME_PERMANENT, PermanentJobError),
            (PROVIDER_OUTCOME_UNCERTAIN, UncertainJobError),
        )
        for outcome, expected_type in cases:
            with self.subTest(outcome=outcome):
                error = ProviderDeliveryError("sanitized", outcome=outcome)
                mapped = handlers._provider_job_error(error)
                self.assertIsInstance(mapped, expected_type)
                self.assertEqual(str(mapped), "sanitized")

    @patch("apps.authn.services.email.send_email.send_notification_email")
    def test_notification_handler_marks_provider_call_and_accepts_success(self, send):
        job = SimpleNamespace(payload={"recipient": "owner@example.com"})
        job.begin_provider_call = Mock(return_value=True)

        def invoke_callback(**kwargs):
            kwargs["before_provider_call"]()
            return True

        send.side_effect = invoke_callback
        handlers.send_notification_email_job(job)
        job.begin_provider_call.assert_called_once_with()

    @patch("apps.authn.services.email.send_email.send_notification_email")
    def test_notification_handler_rejects_lost_claim(self, send):
        job = SimpleNamespace(payload={}, begin_provider_call=Mock(return_value=False))
        send.side_effect = lambda **kwargs: kwargs["before_provider_call"]()

        with self.assertRaises(JobClaimLost):
            handlers.send_notification_email_job(job)

    @patch("apps.authn.services.email.send_email.send_notification_email", return_value=False)
    def test_notification_handler_requires_confirmed_delivery(self, _send):
        job = SimpleNamespace(payload={}, begin_provider_call=Mock(return_value=True))
        with self.assertRaisesMessage(RuntimeError, "did not confirm"):
            handlers.send_notification_email_job(job)

    @patch("apps.authn.services.email.send_email.send_notification_email")
    def test_notification_handler_converts_provider_errors(self, send):
        job = SimpleNamespace(payload={}, begin_provider_call=Mock(return_value=True))
        for outcome, expected_type in (
            (PROVIDER_OUTCOME_TRANSIENT, TransientJobError),
            (PROVIDER_OUTCOME_PERMANENT, PermanentJobError),
            (PROVIDER_OUTCOME_UNCERTAIN, UncertainJobError),
        ):
            with self.subTest(outcome=outcome):
                send.side_effect = ProviderDeliveryError("sanitized", outcome=outcome)
                with self.assertRaises(expected_type):
                    handlers.send_notification_email_job(job)
