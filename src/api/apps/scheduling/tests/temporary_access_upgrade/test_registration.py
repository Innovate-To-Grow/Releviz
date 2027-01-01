from unittest.mock import patch

from rest_framework.test import APIClient

from apps.authn.security import RateLimitDecision
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class RegistrationTests(TemporaryAccessEdgeFixture):
    def test_upgrade_registration_requires_origin_scoped_session_and_member_rate_limit(self):
        endpoint = f"/events/temp-access/upgrade-registration?code={self.event.code}"
        payload = {
            "email": "untrusted@example.com",
            "password": "password123",
            "password_confirm": "password123",
            "first_name": "Formal",
            "last_name": "Name",
        }

        rejected_origin = self.temp_client().post(
            endpoint,
            payload,
            format="json",
            HTTP_ORIGIN="https://attacker.example",
        )
        self.assertEqual(rejected_origin.status_code, 403)
        missing_code = self.temp_client().post(
            "/events/temp-access/upgrade-registration",
            payload,
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(missing_code.status_code, 400)

        with patch(
            "apps.scheduling.endpoints.temporary_access.registration.consume_request_rate_limit"
        ) as consume:
            no_session = APIClient().post(
                endpoint,
                payload,
                format="json",
                HTTP_ORIGIN="http://testserver",
            )
        self.assertEqual(no_session.status_code, 401)
        consume.assert_not_called()

        denied = RateLimitDecision(allowed=False, retry_after=7)
        with (
            patch(
                "apps.scheduling.endpoints.temporary_access.registration.consume_request_rate_limit",
                return_value=denied,
            ) as consume,
            patch(
                "apps.scheduling.endpoints.temporary_access.registration.start_registration"
            ) as start,
        ):
            throttled = self.temp_client().post(
                endpoint,
                payload,
                format="json",
                HTTP_ORIGIN="http://testserver",
            )
        self.assertEqual(throttled.status_code, 429)
        self.assertEqual(consume.call_args.args[0], "register")
        self.assertEqual(consume.call_args.args[2], str(self.temporary.pk))
        start.assert_not_called()
