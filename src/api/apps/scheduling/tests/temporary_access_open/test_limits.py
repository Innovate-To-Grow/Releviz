from unittest.mock import patch

from django.core import mail
from rest_framework.test import APIClient

from apps.authn.models import EmailAuthChallenge
from apps.authn.security import RateLimitDecision
from apps.scheduling.models import (
    TemporaryEventSession,
)
from apps.scheduling.services.temporary_access import temporary_access_rate_identity

from .fixtures import COOKIE, OPEN_URL, LinkOpeningCase


class OpeningRequestTests(LinkOpeningCase):
    def test_equivalent_spellings_of_one_link_share_one_rate_limit_identity(self):
        token = self.invitation.access_token
        canonical = temporary_access_rate_identity(self.event.code, token)
        for code, spelled in (
            (self.event.code.lower(), token),
            (f" {self.event.code} ", token.hex.upper()),
            (self.event.code, f"{{{token}}}"),
        ):
            with self.subTest(code=code, token=spelled):
                self.assertEqual(temporary_access_rate_identity(code, spelled), canonical)

        with patch(
            "apps.scheduling.endpoints.temporary_access.open.consume_request_rate_limit",
            return_value=RateLimitDecision(allowed=True),
        ) as consume:
            for code, spelled in (
                (f"  {self.event.code.lower()} ", str(token).upper()),
                (self.event.code, token.hex),
            ):
                APIClient().post(
                    OPEN_URL,
                    {"code": code, "invitationToken": spelled},
                    format="json",
                )
        identities = {call.args[2] for call in consume.call_args_list}
        self.assertEqual(identities, {canonical})
        self.assertEqual({call.args[0] for call in consume.call_args_list}, {"temp_access_open"})

    def test_one_link_is_limited_to_twenty_opens_per_window_from_any_spelling(self):
        token = str(self.invitation.access_token)
        spellings = [
            {"code": self.event.code, "invitationToken": token},
            {"code": f" {self.event.code} ", "invitationToken": token.upper()},
            {"code": self.event.code, "invitationToken": token.replace("-", "")},
        ]
        for index in range(20):
            response = APIClient().post(
                OPEN_URL,
                spellings[index % len(spellings)],
                format="json",
                REMOTE_ADDR=f"198.51.100.{index + 1}",
            )
            self.assertEqual(response.status_code, 200, index)

        limited = APIClient().post(
            OPEN_URL, spellings[0], format="json", REMOTE_ADDR="198.51.100.99"
        )

        self.assertEqual(limited.status_code, 429)
        self.assertGreater(int(limited["Retry-After"]), 0)
        self.assertEqual(TemporaryEventSession.objects.count(), 20)

    def test_a_throttled_open_returns_429_with_retry_after_and_opens_nothing(self):
        with patch(
            "apps.scheduling.endpoints.temporary_access.open.consume_request_rate_limit",
            return_value=RateLimitDecision(allowed=False, retry_after=7),
        ):
            throttled = self.open()

        self.assertEqual(throttled.status_code, 429)
        self.assertEqual(throttled["Retry-After"], "7")
        self.assertNotIn(COOKIE, throttled.cookies)
        self.assertFalse(TemporaryEventSession.objects.exists())
        self.invitation.refresh_from_db()
        self.assertIsNone(self.invitation.opened_at)

    def test_a_cross_origin_open_is_refused_before_anything_happens(self):
        client = APIClient()

        refused = self.open(client, HTTP_ORIGIN="https://attacker.example")

        self.assertEqual(refused.status_code, 403)
        self.assertNotIn(COOKIE, refused.cookies)
        self.assertFalse(TemporaryEventSession.objects.exists())
        self.invitation.refresh_from_db()
        self.assertIsNone(self.invitation.opened_at)

        allowed = self.open(client, HTTP_ORIGIN="http://testserver")
        self.assertEqual(allowed.status_code, 200, allowed.data)
        self.assertEqual(TemporaryEventSession.objects.count(), 1)

    def test_the_open_endpoint_only_accepts_post(self):
        self.assertEqual(APIClient().get(OPEN_URL).status_code, 405)

    def test_the_code_endpoints_are_gone(self):
        for path in ("request-code", "verify"):
            with self.subTest(path):
                response = APIClient().post(
                    f"/events/temp-access/{path}",
                    {**self.payload(), "verificationCode": "123456"},
                    format="json",
                )
                self.assertEqual(response.status_code, 404)
        self.assertEqual(len(mail.outbox), 0)
        self.assertFalse(EmailAuthChallenge.objects.exists())
        self.assertFalse(TemporaryEventSession.objects.exists())
