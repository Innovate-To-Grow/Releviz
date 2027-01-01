from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from django.test import TestCase, override_settings

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import member_with_optional_contact


class RecoveryAndAuthEmailBranchTests(TestCase):
    def test_mask_email_without_at_and_fallback_to_any_verified_email(self):
        from apps.authn.services.account.channel_select import mask_email, select_recovery_channel

        self.assertEqual(mask_email("local-only"), "local-only")
        member = member_with_optional_contact()
        ContactEmail.objects.create(
            member=member,
            email_address="other@example.com",
            email_type="other",
            verified=True,
        )
        selected = select_recovery_channel(member)
        self.assertEqual(selected.target_email, "other@example.com")

    def test_recovery_count_with_and_without_exclusion(self):
        from apps.authn.services.account.recovery import count_verified_recovery_contacts

        member = member_with_optional_contact(email="primary@example.com")
        contact = member.contact_emails.get()
        self.assertEqual(count_verified_recovery_contacts(member), 1)
        self.assertEqual(count_verified_recovery_contacts(member, exclude_email_pk=contact.pk), 0)

    @override_settings(FRONTEND_URL="", BACKEND_URL="https://backend.example.com/")
    def test_frontend_url_falls_back_to_backend(self):
        from apps.authn.services.account.unsubscribe import build_frontend_absolute_url

        self.assertEqual(
            build_frontend_absolute_url("/account"), "https://backend.example.com/account"
        )

    def test_auth_email_non_email_identifier_and_deduplicated_contacts(self):
        from apps.authn.services.account.auth_email import (
            get_member_auth_emails,
            resolve_login_identifier,
        )

        self.assertIsNone(resolve_login_identifier(""))
        self.assertIsNone(resolve_login_identifier("member-id"))
        member = member_with_optional_contact()
        contacts = [
            SimpleNamespace(email_address="DUP@example.com"),
            SimpleNamespace(email_address="dup@example.com "),
        ]
        with patch(
            "apps.authn.services.account.auth_email.ContactEmail.objects.filter"
        ) as filter_contacts:
            filter_contacts.return_value.order_by.return_value = contacts
            self.assertEqual(get_member_auth_emails(member), ["dup@example.com"])


class ContactEmailServiceBranchTests(TestCase):
    @override_settings(BACKGROUND_JOBS_ENABLED=True)
    def test_notification_queue_failure_is_best_effort(self):
        from apps.authn.services.contacts.contact_emails import (
            _notify_email_owner_in_background,
        )

        with patch(
            "apps.core.services.background_jobs.enqueue_notification_email",
            side_effect=RuntimeError("queue down"),
        ):
            _notify_email_owner_in_background("owner@example.com")

    def test_verify_callback_handles_deleted_and_already_verified_contact(self):
        from apps.authn.services.contacts.contact_emails import verify_contact_email_code
        from apps.authn.services.email.challenges import AuthChallengeInvalid

        member = member_with_optional_contact()
        contact = ContactEmail.objects.create(
            member=member,
            email_address="verify@example.com",
            email_type="primary",
            verified=False,
        )

        def delete_before_approval(**kwargs):
            contact.delete()
            return kwargs["approved_callback"](object())

        with patch(
            "apps.authn.services.contacts.contact_emails.verify_email_code",
            side_effect=delete_before_approval,
        ):
            with self.assertRaises(AuthChallengeInvalid):
                verify_contact_email_code(member=member, contact_email_id=contact.pk, code="123456")

        verified = ContactEmail.objects.create(
            member=member,
            email_address="verified@example.com",
            email_type="primary",
            verified=True,
        )

        def approve(**kwargs):
            return kwargs["approved_callback"](object())

        with patch(
            "apps.authn.services.contacts.contact_emails.verify_email_code",
            side_effect=approve,
        ):
            result = verify_contact_email_code(
                member=member, contact_email_id=verified.pk, code="123456"
            )
        self.assertTrue(result.verified)

    def test_delete_primary_with_no_remaining_email_needs_no_replacement(self):
        from apps.authn.services.contacts.ownership import delete_contact_email

        member = member_with_optional_contact(email="only@example.com", verified=False)
        contact = member.contact_emails.get()
        delete_contact_email(member=member, contact_email_id=contact.pk)
        self.assertFalse(member.contact_emails.exists())

    def test_make_primary_without_old_primary_promotes_target(self):
        from apps.authn.services.contacts.ownership import make_contact_email_primary

        member = member_with_optional_contact()
        target = ContactEmail.objects.create(
            member=member,
            email_address="target@example.com",
            email_type="other",
            verified=True,
        )
        result = make_contact_email_primary(member=member, contact_email_id=target.pk)
        self.assertEqual(result.email_type, "primary")
