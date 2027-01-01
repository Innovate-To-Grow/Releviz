from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APITestCase

from apps.authn.models import ContactEmail, Member
from apps.authn.tests.support.members import member_with_optional_contact


class ContactEmailViewBranchTests(TestCase):
    def test_update_with_no_fields_and_delete_race(self):
        from apps.authn.endpoints.account import contact_emails as views
        from apps.authn.services.email.challenges import AuthChallengeInvalid

        member = member_with_optional_contact(is_active=True)
        contact = ContactEmail.objects.create(
            member=member,
            email_address="other@example.com",
            email_type="other",
            verified=False,
        )
        updated, error = views._update_contact_email(member, contact.pk, {})
        self.assertEqual(updated.pk, contact.pk)
        self.assertEqual(error, "")

        request = SimpleNamespace(user=member)
        with patch.object(
            views,
            "delete_contact_email",
            side_effect=AuthChallengeInvalid("deleted concurrently"),
        ):
            response = views.ContactEmailDetailView().delete(request, contact.pk)
        self.assertEqual(response.status_code, 404)


class UnsubscribeViewBranchTests(APITestCase):
    def test_already_unsubscribed_primary_skips_confirmation_send(self):
        from apps.authn.services.account.unsubscribe import build_unsubscribe_login_token

        member = member_with_optional_contact(email="unsubscribed@example.com", is_active=True)
        contact = member.contact_emails.get()
        contact.subscribe = False
        contact.save(update_fields=["subscribe"])
        token = build_unsubscribe_login_token(member)
        with patch(
            "apps.authn.endpoints.account.unsubscribe_login._send_unsubscribe_confirmation"
        ) as send:
            response = self.client.post(
                "/authn/unsubscribe-login/", {"token": token}, format="json"
            )
        self.assertEqual(response.status_code, 200)
        send.assert_not_called()


class UnsubscribeConfirmationTests(TestCase):
    def test_no_primary_email_skips_send(self):
        """Member without primary email -> send_notification_email not called."""
        import apps.authn.endpoints.account.unsubscribe_login as unsubscribe_login

        member = Member.objects.create_user(first_name="No", last_name="Email", is_active=True)

        with patch("apps.authn.services.email.send_notification_email") as send_mock:
            unsubscribe_login._send_unsubscribe_confirmation(member, "event-token")

        send_mock.assert_not_called()
