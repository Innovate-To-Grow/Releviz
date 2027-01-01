from unittest.mock import patch

from rest_framework.exceptions import ValidationError as DRFValidationError

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.mail.services import EmailDeliveryError
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class ValidationTests(TemporaryAccessEdgeFixture):
    def test_upgrade_registration_errors_do_not_expose_the_session_email(self):
        endpoint = f"/events/temp-access/upgrade-registration?code={self.event.code}"
        payload = {
            "email": "untrusted@example.com",
            "password": "password123",
            "password_confirm": "password123",
            "first_name": "Formal",
            "last_name": "Name",
        }
        with patch(
            "apps.scheduling.endpoints.temporary_access.registration.start_registration",
            side_effect=EmailDeliveryError("edge-temp@example.com delivery failed"),
        ):
            delivery_error = self.temp_client().post(
                endpoint,
                payload,
                format="json",
                HTTP_ORIGIN="http://testserver",
            )
        self.assertEqual(delivery_error.status_code, 503)
        self.assertNotIn("edge-temp@example.com", delivery_error.content.decode())

        with patch(
            "apps.scheduling.endpoints.temporary_access.registration.start_registration",
            side_effect=DRFValidationError({"first_name": "First name is required."}),
        ):
            invalid = self.temp_client().post(
                endpoint,
                payload,
                format="json",
                HTTP_ORIGIN="http://testserver",
            )
        self.assertEqual(invalid.status_code, 400)
        self.assertNotIn("edge-temp@example.com", invalid.content.decode())

        mismatched_member = create_member("upgrade-mismatch@example.com")
        with patch(
            "apps.scheduling.endpoints.temporary_access.registration.start_registration",
            return_value=mismatched_member,
        ):
            with self.assertRaisesRegex(
                RuntimeError,
                "Temporary upgrade registration identity mismatch",
            ):
                self.temp_client().post(
                    endpoint,
                    payload,
                    format="json",
                    HTTP_ORIGIN="http://testserver",
                )

        ContactEmail.objects.filter(member=self.temporary).delete()
        unavailable = self.temp_client().post(
            endpoint,
            payload,
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(unavailable.status_code, 409)
        self.assertNotIn("edge-temp@example.com", unavailable.content.decode())
