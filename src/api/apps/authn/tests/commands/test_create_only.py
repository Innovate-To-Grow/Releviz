import io
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.authn.management.commands.ensure_default_admin import Command
from apps.authn.models import ContactEmail


class EnsureDefaultAdminCreateOnlyTests(TestCase):
    """``--create-only`` is what production runs, so it may never touch an existing identity."""

    def _make_admin(self, *, email, verified=True, email_type="primary", **member_flags):
        Member = get_user_model()
        flags = {"is_active": True, "is_staff": True, "is_superuser": True, **member_flags}
        member = Member.objects.create_user(
            password="existing-password",
            first_name="Existing",
            last_name="Admin",
            **flags,
        )
        contact = ContactEmail.objects.create(
            member=member,
            email_address=email,
            email_type=email_type,
            verified=verified,
            subscribe=True,
        )
        return member, contact

    def test_creates_a_missing_admin(self):
        out = io.StringIO()

        with patch.dict("os.environ", {"DJANGO_SUPERUSER_PASSWORD": "safe-demo-password"}):
            call_command(
                Command(),
                yes=True,
                create_only=True,
                email="bootstrap-admin@example.com",
                stdout=out,
            )

        contact = ContactEmail.objects.get(email_address="bootstrap-admin@example.com")
        self.assertTrue(contact.verified)
        self.assertEqual(contact.email_type, "primary")
        self.assertTrue(contact.member.is_superuser)
        self.assertIn("Default admin created", out.getvalue())

    def test_reports_an_existing_bootstrap_ready_admin_without_changing_it(self):
        member, contact = self._make_admin(email="ready-admin@example.com")
        out = io.StringIO()

        with patch.dict("os.environ", {}, clear=True):
            call_command(
                Command(),
                yes=True,
                create_only=True,
                email="ready-admin@example.com",
                stdout=out,
            )

        member.refresh_from_db()
        contact.refresh_from_db()
        self.assertTrue(member.check_password("existing-password"))
        self.assertTrue(contact.verified)
        self.assertIn("Default admin verified", out.getvalue())
        self.assertNotIn("left unchanged", out.getvalue())

    def test_rejects_an_existing_admin_that_is_not_bootstrap_ready(self):
        member, contact = self._make_admin(email="unverified-admin@example.com", verified=False)

        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaisesMessage(CommandError, "is not bootstrap-ready"):
                call_command(
                    Command(),
                    yes=True,
                    create_only=True,
                    email="unverified-admin@example.com",
                    stdout=io.StringIO(),
                )

        member.refresh_from_db()
        contact.refresh_from_db()
        self.assertTrue(member.check_password("existing-password"))
        self.assertFalse(contact.verified)

    def test_refuses_to_claim_an_unowned_contact(self):
        contact = ContactEmail.objects.create(
            member=None,
            email_address="subscribed@example.com",
            email_type="other",
            verified=False,
            subscribe=True,
        )

        with patch.dict("os.environ", {"DJANGO_SUPERUSER_PASSWORD": "safe-demo-password"}):
            with self.assertRaisesMessage(CommandError, "refusing to claim it"):
                call_command(
                    Command(),
                    yes=True,
                    create_only=True,
                    email="subscribed@example.com",
                    stdout=io.StringIO(),
                )

        contact.refresh_from_db()
        self.assertIsNone(contact.member)
        self.assertEqual(contact.email_type, "other")
        self.assertEqual(get_user_model().objects.count(), 0)

    def test_rejects_an_existing_member_who_is_not_an_admin(self):
        member, _contact = self._make_admin(
            email="ordinary@example.com", is_staff=False, is_superuser=False
        )

        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaisesMessage(CommandError, "is not bootstrap-ready"):
                call_command(
                    Command(),
                    yes=True,
                    create_only=True,
                    email="ordinary@example.com",
                    stdout=io.StringIO(),
                )

        member.refresh_from_db()
        self.assertFalse(member.is_superuser)
