from botocore.exceptions import (
    BotoCoreError,
    ClientError,
    ConnectionClosedError,
    EndpointConnectionError,
    ParamValidationError,
    ReadTimeoutError,
)
from django.test import SimpleTestCase

from apps.core.services.aws.provider_outcomes import (
    PROVIDER_OUTCOME_PERMANENT,
    PROVIDER_OUTCOME_TRANSIENT,
    PROVIDER_OUTCOME_UNCERTAIN,
    classify_aws_send_failure,
)


class ProviderOutcomeTests(SimpleTestCase):
    def test_client_errors_are_classified_by_code_and_status(self):
        transient_code = ClientError(
            {
                "Error": {"Code": "ThrottlingException"},
                "ResponseMetadata": {"HTTPStatusCode": 400},
            },
            "SendEmail",
        )
        transient_status = ClientError(
            {
                "Error": {"Code": "Unknown"},
                "ResponseMetadata": {"HTTPStatusCode": 503},
            },
            "SendEmail",
        )
        permanent = ClientError(
            {
                "Error": {"Code": "MessageRejected"},
                "ResponseMetadata": {"HTTPStatusCode": 400},
            },
            "SendEmail",
        )

        self.assertEqual(
            classify_aws_send_failure(transient_code, provider="SES")[0],
            PROVIDER_OUTCOME_TRANSIENT,
        )
        self.assertEqual(
            classify_aws_send_failure(transient_status, provider="SES")[0],
            PROVIDER_OUTCOME_TRANSIENT,
        )
        self.assertEqual(
            classify_aws_send_failure(permanent, provider="SES")[0],
            PROVIDER_OUTCOME_PERMANENT,
        )

    def test_transport_validation_and_unknown_errors_are_classified(self):
        cases = (
            (
                EndpointConnectionError(endpoint_url="https://ses.example"),
                PROVIDER_OUTCOME_TRANSIENT,
            ),
            (ParamValidationError(report="invalid"), PROVIDER_OUTCOME_PERMANENT),
            (ReadTimeoutError(endpoint_url="https://ses.example"), PROVIDER_OUTCOME_UNCERTAIN),
            (ConnectionClosedError(endpoint_url="https://ses.example"), PROVIDER_OUTCOME_UNCERTAIN),
            (BotoCoreError(), PROVIDER_OUTCOME_UNCERTAIN),
            (RuntimeError("unknown"), PROVIDER_OUTCOME_UNCERTAIN),
        )

        for error, expected in cases:
            with self.subTest(error=type(error).__name__):
                outcome, message = classify_aws_send_failure(error, provider="SES")
                self.assertEqual(outcome, expected)
                self.assertIn("SES", message)
