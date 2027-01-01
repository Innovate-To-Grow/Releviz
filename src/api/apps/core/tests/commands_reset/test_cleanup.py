import os
from unittest.mock import patch

from django.test import TestCase

from apps.core.management.commands import resetdb_helpers as helpers
from apps.core.tests.commands_reset.fixtures import FakeCommand


class RemovePycacheTest(TestCase):
    def test_removes_existing_pycache(self):
        with (
            patch(
                "apps.core.management.commands.resetdb_helpers.os.path.exists", return_value=True
            ),
            patch("apps.core.management.commands.resetdb_helpers.shutil.rmtree") as rmtree,
        ):
            helpers._remove_pycache("/fake/app/migrations")

        rmtree.assert_called_once_with(os.path.join("/fake/app/migrations", "__pycache__"))

    def test_noop_when_pycache_absent(self):
        with (
            patch(
                "apps.core.management.commands.resetdb_helpers.os.path.exists", return_value=False
            ),
            patch("apps.core.management.commands.resetdb_helpers.shutil.rmtree") as rmtree,
        ):
            helpers._remove_pycache("/fake/app/migrations")

        rmtree.assert_not_called()


class CreateDefaultAdminTest(TestCase):
    def test_creates_superuser_and_contact_email(self):
        from apps.authn.models import ContactEmail, Member

        cmd = FakeCommand()
        helpers.create_default_admin(cmd)

        member = Member.objects.get(first_name="Dev", last_name="Admin")
        self.assertTrue(member.is_superuser)
        contact = ContactEmail.objects.get(email_address__iexact="dev-admin@example.com")
        self.assertEqual(contact.member, member)
        self.assertTrue(contact.verified)
        self.assertIn("Created admin user:", cmd.stdout.text)

    def test_skips_when_flag_disabled(self):
        from apps.authn.models import Member

        cmd = FakeCommand()
        cmd.DEV_ADD_ADMIN_USER = False
        helpers.create_default_admin(cmd)

        self.assertFalse(Member.objects.filter(first_name="Dev").exists())
        self.assertIn("Skipping admin user creation", cmd.stdout.text)

    def test_skips_when_admin_email_exists(self):
        from apps.authn.models import ContactEmail, Member

        member = Member.objects.create(first_name="X", last_name="Y")
        ContactEmail.objects.create(
            member=member,
            email_address="dev-admin@example.com",
            email_type="primary",
            verified=True,
        )
        cmd = FakeCommand()
        helpers.create_default_admin(cmd)

        self.assertIn("already exists", cmd.stdout.text)
        # No new superuser was created.
        self.assertFalse(Member.objects.filter(first_name="Dev", last_name="Admin").exists())
