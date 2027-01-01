from unittest.mock import patch

from apps.authn.models import ContactEmail, Member
from apps.authn.services.member_import import import_members_from_excel
from apps.authn.tests.services_workbooks.spreadsheets import ImportMembersExcelCase


class UpdatingTests(ImportMembersExcelCase):
    def test_creates_member_with_emails(self):
        workbook = self._build_full_workbook(
            [
                ["main@example.com", "Ada", "Lovelace", "alt@example.com"],
            ]
        )
        result = import_members_from_excel(workbook)
        self.assertTrue(result.success)
        self.assertEqual(result.created_count, 1)
        self.assertTrue(ContactEmail.objects.filter(email_address="main@example.com").exists())
        self.assertTrue(ContactEmail.objects.filter(email_address="alt@example.com").exists())

    def test_exception_during_create_sets_failure(self):
        workbook = self._build_workbook([["boom@example.com", "Ada", "Lovelace"]])
        with patch(
            "apps.authn.services.member_import.excel.Member.objects.bulk_create",
            side_effect=RuntimeError("db blew up"),
        ):
            result = import_members_from_excel(workbook)
        self.assertFalse(result.success)
        self.assertEqual(result.created_count, 0)
        self.assertTrue(any("Error creating members" in e for e in result.errors))

    # ── Update path (operations.py) ──────────────────────
    def test_update_existing_updates_contacts(self):
        member = Member.objects.create_user(
            password="StrongPass123!", first_name="Old", last_name="Name"
        )
        ContactEmail.objects.create(
            member=member,
            email_address="upd@example.com",
            email_type="primary",
            verified=False,
            subscribe=False,
        )
        workbook = self._build_full_workbook(
            [
                ["upd@example.com", "New", "Name", "second@example.com"],
            ]
        )
        result = import_members_from_excel(workbook, update_existing=True)
        member.refresh_from_db()
        self.assertTrue(result.success)
        self.assertEqual(result.updated_count, 1)
        self.assertEqual(member.first_name, "New")
        self.assertTrue(ContactEmail.objects.filter(member=member, email_type="secondary").exists())

    def test_update_existing_member_permission_callback_denies_update(self):
        member = Member.objects.create_user(
            password="StrongPass123!", first_name="Old", last_name="Name"
        )
        ContactEmail.objects.create(
            member=member, email_address="denied@example.com", email_type="primary", verified=True
        )
        workbook = self._build_full_workbook(
            [
                ["denied@example.com", "New", "Name", "attacker@example.net"],
            ]
        )

        result = import_members_from_excel(
            workbook, update_existing=True, update_member_allowed=lambda member: False
        )

        member.refresh_from_db()
        self.assertTrue(result.success)
        self.assertEqual(result.updated_count, 0)
        self.assertEqual(result.skipped_count, 1)
        self.assertEqual(member.first_name, "Old")
        self.assertFalse(
            ContactEmail.objects.filter(
                member=member, email_address="attacker@example.net"
            ).exists()
        )
        self.assertTrue(any("permission" in error for error in result.errors))

    def test_update_existing_clears_secondary(self):
        member = Member.objects.create_user(
            password="StrongPass123!", first_name="Old", last_name="Name"
        )
        ContactEmail.objects.create(
            member=member, email_address="repl@example.com", email_type="primary", verified=True
        )
        ContactEmail.objects.create(
            member=member, email_address="oldsec@example.com", email_type="secondary", verified=True
        )
        # Import with no secondary email -> secondary deleted
        workbook = self._build_full_workbook(
            [
                ["repl@example.com", "New", "Name", ""],
            ]
        )
        result = import_members_from_excel(workbook, update_existing=True)
        member.refresh_from_db()
        self.assertTrue(result.success)
        self.assertEqual(result.updated_count, 1)
        self.assertFalse(
            ContactEmail.objects.filter(member=member, email_type="secondary").exists()
        )

    def test_update_existing_member_not_resolved_is_skipped(self):
        # The primary ContactEmail exists (so the row is routed to update), but the
        # row's email only matches a *secondary* contact -> member_map lookup misses
        # -> bulk_update_members skips it.
        member = Member.objects.create_user(
            password="StrongPass123!", first_name="Old", last_name="Name"
        )
        # Primary contact under a DIFFERENT casing-insensitive address so the
        # existing_emails set sees it (routes to update), but it is stored as secondary.
        ContactEmail.objects.create(
            member=member, email_address="ghost@example.com", email_type="secondary", verified=True
        )
        workbook = self._build_workbook([["ghost@example.com", "New", "Name"]])

        result = import_members_from_excel(workbook, update_existing=True)

        # No primary-type contact matched -> member_map miss -> skipped.
        self.assertEqual(result.updated_count, 0)
        self.assertEqual(result.skipped_count, 1)

    def test_update_single_member_error_is_recorded(self):
        member = Member.objects.create_user(
            password="StrongPass123!", first_name="Old", last_name="Name"
        )
        ContactEmail.objects.create(
            member=member, email_address="errrow@example.com", email_type="primary", verified=True
        )
        workbook = self._build_workbook([["errrow@example.com", "New", "Name"]])

        from apps.authn.services.member_import import operations

        with patch.object(
            operations, "update_single_member", side_effect=RuntimeError("update boom")
        ):
            result = import_members_from_excel(workbook, update_existing=True)

        self.assertEqual(result.skipped_count, 1)
        self.assertTrue(any("update boom" in e for e in result.errors))
