from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.utils import timezone

from apps.scheduling.models import RosterImportBatch
from apps.scheduling.services import roster_imports
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class ExpiryTests(RosterImportDatabaseEdgeCase):
    def test_expired_committed_and_repeated_cancel_contracts(self):
        expired = self.preview()
        expired.expires_at = timezone.now() - timedelta(seconds=1)
        expired.save(update_fields=["expires_at", "updated_at"])
        with self.assertRaisesMessage(roster_imports.RosterImportError, "expired") as raised:
            roster_imports.update_roster_import(batch=expired, data={})
        self.assertEqual(raised.exception.status_code, 410)
        expired.status = RosterImportBatch.Status.EXPIRED
        expired.save(update_fields=["status", "updated_at"])
        self.assertTrue(roster_imports.expire_roster_import_preview(expired))

        canceled = self.preview("name,email\nCancel,cancel-edge@example.com")
        roster_imports.cancel_roster_import(canceled)
        repeated = roster_imports.cancel_roster_import(canceled)
        self.assertEqual(repeated.status, RosterImportBatch.Status.CANCELED)

        committed = self.preview("name,email\nCommit,commit-edge@example.com")
        self.assertEqual(self.commit(committed).status_code, 201)
        with self.assertRaisesMessage(roster_imports.RosterImportError, "cannot be canceled"):
            roster_imports.cancel_roster_import(committed)
        with self.assertRaisesMessage(roster_imports.RosterImportError, "can no longer be changed"):
            roster_imports.update_roster_import(batch=committed, data={})

    def test_expiry_cleanup_tolerates_a_concurrent_preview_removal(self):
        batch = self.preview("name,email\nRace,race-expiry-edge@example.com")
        batch.expires_at = timezone.now() - timedelta(seconds=1)
        batch.save(update_fields=["expires_at", "updated_at"])
        locked_query = MagicMock()
        locked_query.filter.return_value.first.return_value = None
        with patch.object(
            RosterImportBatch.objects,
            "select_for_update",
            return_value=locked_query,
        ):
            self.assertEqual(roster_imports.expire_stale_roster_imports(), 1)
        batch.refresh_from_db()
        self.assertEqual(batch.status, RosterImportBatch.Status.PREVIEW)
