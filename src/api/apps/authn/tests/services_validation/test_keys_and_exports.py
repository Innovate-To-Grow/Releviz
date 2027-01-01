from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.test import TestCase

from apps.authn.models import Member, RSAKeypair
from apps.authn.tests.support.members import member_with_optional_contact


class RsaManagerBranchTests(TestCase):
    def test_concurrent_key_creation_fetches_winner(self):
        from apps.authn.services.security import rsa_manager

        winner = SimpleNamespace(name=rsa_manager.AUTH_KEY_NAME, is_active=True)
        query = MagicMock()
        query.filter.return_value.first.return_value = None
        query.get.return_value = winner
        with (
            patch.object(rsa_manager, "purge_retired_auth_keypairs"),
            patch.object(RSAKeypair.objects, "select_for_update", return_value=query),
            patch.object(
                RSAKeypair.objects,
                "create",
                side_effect=__import__("django.db", fromlist=["IntegrityError"]).IntegrityError,
            ),
        ):
            self.assertIs(rsa_manager.get_or_create_auth_keypair(), winner)


class ExportAndImportBranchTests(TestCase):
    def test_empty_vcard_export_and_claimed_contact_append_paths(self):
        from apps.authn.services.member_import.excel import _append_contact_records
        from apps.authn.services.members.export_vcf import export_members_to_vcard

        self.assertEqual(export_members_to_vcard(Member.objects.none()), b"")
        member = member_with_optional_contact()
        parsed = {
            "primary_email": "primary@example.com",
            "primary_verified": True,
            "primary_subscribed": True,
            "secondary_email": "secondary@example.com",
            "secondary_verified": False,
            "secondary_subscribed": False,
        }
        pending = []
        claimed = {"primary@example.com", "secondary@example.com"}
        _append_contact_records(member, parsed, pending, claimed)
        self.assertEqual(pending, [])

    def test_bulk_update_skips_claimed_secondary(self):
        from apps.authn.services.member_import.operations import update_single_member

        member = member_with_optional_contact(email="primary@example.com")
        parsed = {
            "primary_email": "primary@example.com",
            "primary_verified": True,
            "primary_subscribed": True,
            "secondary_email": "claimed@example.com",
            "secondary_verified": False,
            "secondary_subscribed": False,
            "first_name": "Updated",
            "middle_name": "",
            "last_name": "Member",
            "organization": "",
            "title": "",
            "access_level": member.access_level,
            "is_active": member.is_active,
            "is_staff": member.is_staff,
        }
        result = update_single_member(
            member, parsed, {"primary@example.com", "claimed@example.com"}
        )
        self.assertEqual(result.pk, member.pk)
        self.assertFalse(member.contact_emails.filter(email_address="claimed@example.com").exists())
