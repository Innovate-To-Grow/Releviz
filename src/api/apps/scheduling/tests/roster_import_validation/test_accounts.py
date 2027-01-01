from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Participant
from apps.scheduling.services import roster_imports
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class AccountsTests(RosterImportDatabaseEdgeCase):
    def test_account_rules_flag_rows_sharing_one_account_until_one_is_deselected(self):
        shared = create_member("shared-rule-edge@example.com")
        ContactEmail.objects.create(
            member=shared,
            email_address="shared-alias-rule-edge@example.com",
            email_type="secondary",
            verified=True,
        )
        shared_message = "Another selected row already uses this person's account."
        batch = self.preview(
            "name,email\n"
            "Primary,shared-rule-edge@example.com\n"
            "Alias,shared-alias-rule-edge@example.com\n"
        )

        def errors():
            return {
                row.email: row.validation_errors
                for row in batch.rows.filter(row_number__gt=1).order_by("row_number")
            }

        self.assertEqual(
            errors(),
            {
                "shared-rule-edge@example.com": [shared_message],
                "shared-alias-rule-edge@example.com": [shared_message],
            },
        )
        self.assertEqual(
            batch.summary,
            {
                "total": 2,
                "selected": 2,
                "valid": 0,
                "invalid": 2,
                "conflicts": 0,
                "ready": 0,
                "needsFix": 2,
                "mergedDuplicates": 0,
                "skipped": 0,
            },
        )

        alias = batch.rows.get(email="shared-alias-rule-edge@example.com")
        roster_imports.update_roster_import(
            batch=batch,
            data={"rowUpdates": [{"id": str(alias.pk), "selected": False}]},
        )
        self.assertEqual(
            errors(),
            {
                "shared-rule-edge@example.com": [],
                "shared-alias-rule-edge@example.com": [],
            },
        )
        batch.refresh_from_db()
        self.assertEqual(
            batch.summary,
            {
                "total": 2,
                "selected": 1,
                "valid": 1,
                "invalid": 0,
                "conflicts": 0,
                "ready": 1,
                "needsFix": 0,
                "mergedDuplicates": 0,
                "skipped": 1,
            },
        )
        committed = self.commit(batch)
        self.assertEqual(committed.status_code, 201, committed.data)
        self.assertEqual(committed.data["receipt"]["createdCount"], 1)
        self.assertEqual(Participant.objects.get(event=self.event).member, shared)

        inactive = create_member("inactive-shared-rule-edge@example.com", is_active=False)
        ContactEmail.objects.create(
            member=inactive,
            email_address="inactive-alias-rule-edge@example.com",
            email_type="secondary",
            verified=True,
        )
        both_kinds = self.preview(
            "name,email\n"
            "Inactive,inactive-shared-rule-edge@example.com\n"
            "Inactive alias,inactive-alias-rule-edge@example.com\n"
        )
        self.assertEqual(
            {row.email: row.validation_errors for row in both_kinds.rows.filter(row_number__gt=1)},
            {
                "inactive-shared-rule-edge@example.com": [
                    "This email belongs to an inactive account.",
                    shared_message,
                ],
                "inactive-alias-rule-edge@example.com": [
                    "This email belongs to an inactive account.",
                    shared_message,
                ],
            },
        )
