import logging
from types import SimpleNamespace
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from apps.core.utils.error_tracking import initialize_error_tracking, scrub_error_event
from apps.core.utils.logging import RequestContextFilter, _json_value, request_id_context


class ErrorTrackingEdgeTests(SimpleTestCase):
    def test_scrubber_removes_all_privacy_sensitive_sections(self):
        event = {
            "request": {},
            "user": {},
            "breadcrumbs": [],
            "extra": {},
            "tags": {},
            "exception": {"values": []},
        }

        scrubbed = scrub_error_event(event, {"hint": True})

        self.assertEqual(scrubbed, {"exception": {"values": []}})

    def test_initialization_is_disabled_without_dsn(self):
        self.assertFalse(
            initialize_error_tracking(
                dsn="", environment="test", release="", traces_sample_rate="0"
            )
        )

    def test_invalid_sample_rates_are_rejected(self):
        with self.assertRaisesMessage(ImproperlyConfigured, "must be a number"):
            initialize_error_tracking(
                dsn="https://dsn.example", environment="", release="", traces_sample_rate="bad"
            )
        with self.assertRaisesMessage(ImproperlyConfigured, "between 0 and 1"):
            initialize_error_tracking(
                dsn="https://dsn.example", environment="", release="", traces_sample_rate="2"
            )

    @patch("apps.core.utils.error_tracking.sentry_init")
    def test_valid_configuration_initializes_privacy_bounded_sentry(self, sentry_init):
        self.assertTrue(
            initialize_error_tracking(
                dsn="https://dsn.example",
                environment="production",
                release="release-1",
                traces_sample_rate="0.25",
            )
        )
        self.assertEqual(sentry_init.call_args.kwargs["traces_sample_rate"], 0.25)
        self.assertFalse(sentry_init.call_args.kwargs["send_default_pii"])


class StructuredLoggingEdgeTests(SimpleTestCase):
    def test_nonprimitive_values_are_stringified(self):
        self.assertEqual(_json_value(SimpleNamespace(name="value")), "namespace(name='value')")

    def test_request_filter_preserves_existing_request_id(self):
        token = request_id_context.set("context-id")
        try:
            record = logging.LogRecord("test", logging.INFO, __file__, 1, "event", (), None)
            record.request_id = "existing-id"
            self.assertTrue(RequestContextFilter().filter(record))
            self.assertEqual(record.request_id, "existing-id")
        finally:
            request_id_context.reset(token)
