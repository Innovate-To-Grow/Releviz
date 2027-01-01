from unittest.mock import MagicMock, patch

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import RosterImportRow
from apps.scheduling.services import roster_imports
from apps.scheduling.services.roster_writes.accounts import _resolve_members
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class MembersTests(RosterImportDatabaseEdgeCase):
    def test_member_resolution_rejects_unsafe_identities_and_adopts_orphan(self):
        inactive = create_member("inactive-edge@example.com", is_active=False)
        unverified = create_member("unverified-edge@example.com", contact_verified=False)
        for email, expected in [
            (inactive.email, "inactive account"),
            (unverified.email, "unverified full account"),
        ]:
            row = RosterImportRow(name="Unsafe", email=email)
            with (
                self.subTest(email=email),
                self.assertRaisesMessage(roster_imports.RosterImportError, expected),
            ):
                _resolve_members([row])

        orphan = ContactEmail.objects.create(
            member=None,
            email_address="orphan-edge@example.com",
            email_type="other",
            verified=True,
        )
        resolved = _resolve_members(
            [RosterImportRow(name="Orphan", email="orphan-edge@example.com")]
        )
        orphan.refresh_from_db()
        self.assertEqual(orphan.member, resolved["orphan-edge@example.com"])
        self.assertEqual(orphan.email_type, "primary")
        self.assertFalse(orphan.verified)

        shared = create_member("shared-primary-edge@example.com")
        ContactEmail.objects.create(
            member=shared,
            email_address="shared-other-edge@example.com",
            email_type="secondary",
            verified=True,
        )
        with self.assertRaisesMessage(roster_imports.RosterImportError, "same account"):
            _resolve_members(
                [
                    RosterImportRow(name="One", email="shared-primary-edge@example.com"),
                    RosterImportRow(name="Two", email="shared-other-edge@example.com"),
                ]
            )

        locked_query = MagicMock()
        locked_query.filter.return_value.order_by.return_value = []
        with (
            patch.object(
                type(shared).objects,
                "select_for_update",
                return_value=locked_query,
            ),
            self.assertRaisesMessage(roster_imports.RosterImportError, "account changed"),
        ):
            _resolve_members(
                [
                    RosterImportRow(
                        name="Concurrent",
                        email="shared-primary-edge@example.com",
                    )
                ]
            )

    def test_account_rules_flag_only_selected_rows_bound_to_blocked_accounts(self):
        ContactEmail.objects.create(
            member=None,
            email_address="orphan-rule-edge@example.com",
            email_type="other",
            verified=True,
        )
        create_member("inactive-rule-edge@example.com", is_active=False)
        create_member("unverified-rule-edge@example.com", contact_verified=False)
        create_member(
            "temporary-rule-edge@example.com",
            contact_verified=False,
            access_level="temporary",
        )
        create_member("verified-rule-edge@example.com")
        create_member("deselected-rule-edge@example.com", is_active=False)
        batch = self.preview(
            "name,email\n"
            "Unknown,unknown-rule-edge@example.com\n"
            "Orphan,orphan-rule-edge@example.com\n"
            "Inactive,inactive-rule-edge@example.com\n"
            "Unverified,unverified-rule-edge@example.com\n"
            "Temporary,temporary-rule-edge@example.com\n"
            "Verified,verified-rule-edge@example.com\n"
            "Deselected,deselected-rule-edge@example.com\n"
        )
        deselected = batch.rows.get(email="deselected-rule-edge@example.com")
        self.assertEqual(
            deselected.validation_errors,
            ["This email belongs to an inactive account."],
        )
        roster_imports.update_roster_import(
            batch=batch,
            data={"rowUpdates": [{"id": str(deselected.pk), "selected": False}]},
        )

        errors = {
            row.email: row.validation_errors
            for row in batch.rows.filter(row_number__gt=1).order_by("row_number")
        }
        self.assertEqual(
            errors,
            {
                "unknown-rule-edge@example.com": [],
                "orphan-rule-edge@example.com": [],
                "inactive-rule-edge@example.com": ["This email belongs to an inactive account."],
                "unverified-rule-edge@example.com": [
                    "This email belongs to an unverified full account."
                ],
                "temporary-rule-edge@example.com": [],
                "verified-rule-edge@example.com": [],
                "deselected-rule-edge@example.com": [],
            },
        )
        batch.refresh_from_db()
        self.assertEqual(
            batch.summary,
            {
                "total": 7,
                "selected": 6,
                "valid": 4,
                "invalid": 2,
                "conflicts": 0,
                "ready": 4,
                "needsFix": 2,
                "mergedDuplicates": 0,
                "skipped": 1,
            },
        )
