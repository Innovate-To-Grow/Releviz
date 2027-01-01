from unittest.mock import patch

from apps.authn.models import ContactEmail, Member
from apps.authn.tests.api_email_code.deletion import EmailCodeDeleteAccountCase
from apps.scheduling.models import EventResultInvalidation, UserEvent


@patch("apps.authn.services.email.send_email.send_verification_email")
@patch("apps.authn.services.verification.policy._random_code", return_value="654321")
class DeleteConfirmationTests(EmailCodeDeleteAccountCase):
    def test_request_delete_account_code(self, _mock_code, mock_send):
        response = self.client.post("/authn/delete-account/request-code/", {}, format="json")
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.data["message"], "Deletion verification code sent.")
        mock_send.assert_called_once()

    def test_verify_delete_account_code_rejects_wrong_code(self, _mock_code, _mock_send):
        self.client.post("/authn/delete-account/request-code/", {}, format="json")

        response = self.client.post(
            "/authn/delete-account/verify-code/",
            {"code": "000000"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("detail", response.data)

    def test_confirm_delete_account_removes_member_and_related_records(
        self, _mock_code, _mock_send
    ):
        self.client.post("/authn/delete-account/request-code/", {}, format="json")
        verify_response = self.client.post(
            "/authn/delete-account/verify-code/",
            {"code": "654321"},
            format="json",
        )
        self.assertEqual(verify_response.status_code, 200)
        token = verify_response.data["verification_token"]

        confirm_response = self.client.post(
            "/authn/delete-account/confirm/",
            {"verification_token": token},
            format="json",
        )
        self.assertEqual(confirm_response.status_code, 200)
        self.assertEqual(confirm_response.data["message"], "Account deleted successfully.")

        self.assertFalse(Member.objects.filter(pk=self.member.pk).exists())
        self.assertFalse(ContactEmail.objects.filter(pk=self.primary_email.pk).exists())
        self.assertFalse(UserEvent.objects.filter(pk=self.user_event.pk).exists())
        self.assertTrue(
            EventResultInvalidation.objects.filter(
                event=self.event,
                processed_at__isnull=True,
            ).exists()
        )
