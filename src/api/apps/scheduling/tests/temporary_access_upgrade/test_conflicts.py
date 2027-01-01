from unittest.mock import patch

from apps.authn.models import ContactEmail, EmailAuthChallenge
from apps.authn.services.members.register import start_registration
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class ConflictsTests(TemporaryAccessEdgeFixture):
    def test_upgrade_registration_uses_session_email_and_standard_verify_upgrades_in_place(self):
        endpoint = f"/events/temp-access/upgrade-registration?code={self.event.code}"
        client = self.temp_client()
        untrusted_email = "untrusted@example.com"
        verification_code = "123456"
        with (
            patch(
                "apps.scheduling.endpoints.temporary_access.registration.start_registration",
                wraps=start_registration,
            ) as registration_start,
            patch(
                "apps.scheduling.endpoints.temporary_access.registration.security_logger.info"
            ) as log_info,
            patch(
                "apps.authn.services.verification.policy._random_code",
                return_value=verification_code,
            ),
            patch(
                "apps.authn.services.email.send_email.send_verification_email"
            ) as send_verification,
            patch(
                "apps.authn.services.members.register.decrypt_password",
                return_value="new-password-123",
            ),
        ):
            response = client.post(
                endpoint,
                {
                    "email": untrusted_email,
                    "password": "new-password-123",
                    "password_confirm": "new-password-123",
                    "first_name": "Formal",
                    "last_name": "Identity",
                },
                format="json",
                HTTP_ORIGIN="http://testserver",
            )

        self.assertEqual(response.status_code, 202, response.data)
        registration_start.assert_called_once()
        send_verification.assert_called_once()
        self.assertEqual(
            registration_start.call_args.kwargs,
            {"_temporary_upgrade_member_id": self.temporary.pk},
        )
        self.assertEqual(
            registration_start.call_args.args[0]["email"],
            "edge-temp@example.com",
        )
        response_text = response.content.decode()
        self.assertNotIn("edge-temp@example.com", response_text)
        self.assertNotIn(untrusted_email, response_text)
        self.assertEqual(response.wsgi_request.get_full_path(), endpoint)
        self.assertNotIn("email=", response.wsgi_request.get_full_path())
        self.assertIn("no-store", response["Cache-Control"])
        self.assertTrue({"Cookie", "Origin"}.issubset(response["Vary"].split(", ")))

        # Starting the upgrade only needs the link, so it must not write the
        # password or name: they are applied when the emailed code is verified.
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.first_name, "Temp")
        self.assertEqual(self.temporary.last_name, "Member")
        self.assertEqual(self.temporary.email, "edge-temp@example.com")
        self.assertEqual(self.temporary.access_level, "temporary")
        self.assertTrue(self.temporary.is_active)
        self.assertFalse(self.temporary.has_usable_password())
        self.assertFalse(ContactEmail.objects.filter(email_address=untrusted_email).exists())
        challenge = EmailAuthChallenge.objects.get(
            member=self.temporary,
            purpose=EmailAuthChallenge.Purpose.REGISTER,
            status=EmailAuthChallenge.Status.PENDING,
        )
        self.assertEqual(challenge.target_email, "edge-temp@example.com")
        log_info.assert_called_once_with(
            "temporary_upgrade_registration_started",
            extra={
                "event_id": str(self.event.pk),
                "member_id": str(self.temporary.pk),
                "temporary_session_id": str(self.session.pk),
            },
        )
        self.assertNotIn("edge-temp@example.com", str(log_info.call_args))

        pending_session = client.get(f"/events/temp-access/session?code={self.event.code}")
        self.assertEqual(pending_session.status_code, 200, pending_session.data)

        with patch(
            "apps.authn.services.members.register.decrypt_password",
            return_value="new-password-123",
        ):
            verified = client.post(
                "/authn/register/verify-code/",
                {
                    "email": "edge-temp@example.com",
                    "code": verification_code,
                    "password": "new-password-123",
                    "password_confirm": "new-password-123",
                    "first_name": "Formal",
                    "last_name": "Identity",
                },
                format="json",
            )
        self.assertEqual(verified.status_code, 200, verified.data)
        self.assertEqual(verified.data["user"]["member_uuid"], str(self.temporary.pk))
        self.temporary.refresh_from_db()
        self.assertTrue(self.temporary.check_password("new-password-123"))
        self.assertEqual(self.temporary.first_name, "Formal")
        self.assertEqual(self.temporary.last_name, "Identity")
        self.session.refresh_from_db()
        self.participant.refresh_from_db()
        self.assertEqual(self.temporary.access_level, "full")
        self.assertTrue(ContactEmail.objects.get(member=self.temporary).verified)
        self.assertIsNotNone(self.session.revoked_at)
        self.assertEqual(self.participant.member_id, self.temporary.pk)
        self.assertEqual(self.participant.participant_name, "Formal Identity")
        # The upgrade hands the response to the person.
        self.assertIsNotNone(self.participant.response_claimed_at)
