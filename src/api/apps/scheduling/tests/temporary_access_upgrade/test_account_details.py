from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.models import EmailAuthChallenge
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class UpgradeDetailsTests(TemporaryAccessEdgeFixture):
    def _start_upgrade(self, client, password, first_name="Attacker", last_name="Chosen"):
        with patch(
            "apps.authn.services.members.register.decrypt_password",
            side_effect=lambda value, _key: value,
        ):
            return client.post(
                f"/events/temp-access/upgrade-registration?code={self.event.code}",
                {
                    "password": password,
                    "password_confirm": password,
                    "first_name": first_name,
                    "last_name": last_name,
                },
                format="json",
                HTTP_ORIGIN="http://testserver",
            )

    def _verify_upgrade(self, code, **details):
        with patch(
            "apps.authn.services.members.register.decrypt_password",
            side_effect=lambda value, _key: value,
        ):
            return APIClient().post(
                "/authn/register/verify-code/",
                {"email": "edge-temp@example.com", "code": code, **details},
                format="json",
            )

    def test_link_holder_cannot_plant_a_password_for_a_later_passwordless_upgrade(self):
        with patch("apps.authn.services.email.send_email.send_verification_email"):
            started = self._start_upgrade(self.temp_client(), "attacker-password-1")
        self.assertEqual(started.status_code, 202, started.data)
        self.temporary.refresh_from_db()
        self.assertFalse(self.temporary.check_password("attacker-password-1"))
        self.assertFalse(self.temporary.has_usable_password())

        # The person later upgrades through the passwordless route, mailbox only.
        EmailAuthChallenge.objects.filter(member=self.temporary).update(
            last_sent_at=timezone.now() - timedelta(minutes=5)
        )
        with (
            patch("apps.authn.services.verification.policy._random_code", return_value="654321"),
            patch("apps.authn.services.email.send_email.send_verification_email"),
        ):
            requested = APIClient().post(
                "/authn/email-auth/request-code/",
                {"email": "edge-temp@example.com", "source": "event_registration"}
                | {"event": self.event.code},
                format="json",
            )
            self.assertEqual(requested.status_code, 202, requested.data)
        verified = APIClient().post(
            "/authn/email-auth/verify-code/",
            {"email": "edge-temp@example.com", "code": "654321"},
            format="json",
        )
        self.assertEqual(verified.status_code, 200, verified.data)
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.access_level, "full")
        self.assertFalse(self.temporary.check_password("attacker-password-1"))
        self.assertFalse(self.temporary.has_usable_password())
        self.assertEqual((self.temporary.first_name, self.temporary.last_name), ("Temp", "Member"))

    def test_starting_an_upgrade_rejects_a_weak_password_before_any_code_is_sent(self):
        with patch("apps.authn.services.email.send_email.send_verification_email") as send:
            weak = self._start_upgrade(self.temp_client(), "password")

        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.data)
        send.assert_not_called()
        self.assertFalse(
            EmailAuthChallenge.objects.filter(
                member=self.temporary, purpose=EmailAuthChallenge.Purpose.REGISTER
            ).exists()
        )
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.access_level, "temporary")

    def test_link_holder_restarting_an_upgrade_cannot_replace_the_persons_password(self):
        with (
            patch("apps.authn.services.verification.policy._random_code", return_value="111111"),
            patch("apps.authn.services.email.send_email.send_verification_email"),
        ):
            self.assertEqual(
                self._start_upgrade(
                    self.temp_client(), "person-password-1", "Real", "Person"
                ).status_code,
                202,
            )
        EmailAuthChallenge.objects.filter(member=self.temporary).update(
            last_sent_at=timezone.now() - timedelta(minutes=5)
        )
        with (
            patch("apps.authn.services.verification.policy._random_code", return_value="222222"),
            patch("apps.authn.services.email.send_email.send_verification_email"),
        ):
            self.assertEqual(
                self._start_upgrade(self.temp_client(), "attacker-password-1").status_code, 202
            )

        verified = self._verify_upgrade(
            "222222",
            password="person-password-1",
            password_confirm="person-password-1",
            first_name="Real",
            last_name="Person",
        )
        self.assertEqual(verified.status_code, 200, verified.data)
        self.temporary.refresh_from_db()
        self.assertTrue(self.temporary.check_password("person-password-1"))
        self.assertFalse(self.temporary.check_password("attacker-password-1"))
        self.assertEqual(self.temporary.first_name, "Real")

    def test_upgrade_verification_rejects_bad_details_without_spending_the_code(self):
        with (
            patch("apps.authn.services.verification.policy._random_code", return_value="333333"),
            patch("apps.authn.services.email.send_email.send_verification_email"),
        ):
            self.assertEqual(
                self._start_upgrade(self.temp_client(), "person-password-1").status_code, 202
            )

        mismatch = self._verify_upgrade(
            "333333",
            password="person-password-1",
            password_confirm="different-password-2",
            first_name="Real",
            last_name="Person",
        )
        self.assertEqual(mismatch.status_code, 400)
        self.assertIn("password_confirm", mismatch.data)
        weak = self._verify_upgrade(
            "333333",
            password="password",
            password_confirm="password",
            first_name="Real",
            last_name="Person",
        )
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.data)
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.access_level, "temporary")
        challenge = EmailAuthChallenge.objects.get(
            member=self.temporary, purpose=EmailAuthChallenge.Purpose.REGISTER
        )
        self.assertEqual(challenge.status, EmailAuthChallenge.Status.PENDING)

        # Without details the code still completes a passwordless upgrade.
        verified = self._verify_upgrade("333333")
        self.assertEqual(verified.status_code, 200, verified.data)
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.access_level, "full")
        self.assertFalse(self.temporary.has_usable_password())
