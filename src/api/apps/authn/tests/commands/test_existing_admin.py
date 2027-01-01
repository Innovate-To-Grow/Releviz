import io
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.authn.management.commands.ensure_default_admin import Command
from apps.authn.models import ContactEmail


class ExistingAdminTests(TestCase):
    def test_existing_admin_does_not_require_password_secret(self):
        Member = get_user_model()
        member = Member.objects.create_user(
            password="existing-password",
            first_name="Existing",
            last_name="Admin",
            is_active=True,
            is_staff=True,
            is_superuser=True,
        )
        ContactEmail.objects.create(
            member=member,
            email_address="existing-admin@example.com",
            email_type="primary",
            verified=True,
            subscribe=True,
        )

        with patch.dict("os.environ", {}, clear=True):
            call_command(
                Command(),
                yes=True,
                email="existing-admin@example.com",
                stdout=io.StringIO(),
            )

        member.refresh_from_db()
        self.assertTrue(member.check_password("existing-password"))

    def test_ambiguous_contact_case_variants_are_rejected(self):
        with patch.object(ContactEmail.objects, "select_for_update") as select_for_update:
            select_for_update.return_value.filter.return_value.order_by.return_value.__getitem__.return_value = [
                object(),
                object(),
            ]
            with self.assertRaisesMessage(CommandError, "matches multiple contact records"):
                Command._find_contact_for_update("duplicate@example.com")

        self.assertEqual(get_user_model().objects.count(), 0)

    def test_existing_admin_with_unverified_contact_is_rejected_unchanged(self):
        Member = get_user_model()
        member = Member.objects.create_user(
            password="existing-password",
            first_name="Existing",
            last_name="Admin",
            is_active=True,
            is_staff=True,
            is_superuser=True,
        )
        contact = ContactEmail.objects.create(
            member=member,
            email_address="unverified-admin@example.com",
            email_type="primary",
            verified=False,
            subscribe=False,
        )

        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaisesMessage(CommandError, "contact is not verified"):
                call_command(
                    Command(),
                    yes=True,
                    email="unverified-admin@example.com",
                    stdout=io.StringIO(),
                )

        member.refresh_from_db()
        contact.refresh_from_db()
        self.assertEqual(member.first_name, "Existing")
        self.assertEqual(member.last_name, "Admin")
        self.assertTrue(member.is_active)
        self.assertTrue(member.is_staff)
        self.assertTrue(member.is_superuser)
        self.assertTrue(member.check_password("existing-password"))
        self.assertFalse(contact.verified)
        self.assertFalse(contact.subscribe)
