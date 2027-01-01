import uuid

from django.utils import timezone

from apps.scheduling.models import (
    EventResultInvalidation,
    ParticipantGroup,
    RosterBulkUpdateReceipt,
    RosterImportReceipt,
)
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class ModelStringsTests(RosterImportDatabaseEdgeCase):
    def test_model_strings_for_new_roster_entities(self):
        batch = self.preview()
        row = batch.rows.get(row_number=2)
        self.assertIn(self.event.code, str(batch))
        self.assertIn("Pasted data:2", str(row))
        receipt_response = self.commit(batch)
        receipt = RosterImportReceipt.objects.get(pk=receipt_response.data["receipt"]["id"])
        self.assertIn(self.event.code, str(receipt))
        invalidation = EventResultInvalidation.objects.create(event=self.event)
        self.assertIn("pending", str(invalidation))
        invalidation.processed_at = timezone.now()
        invalidation.save(update_fields=["processed_at", "updated_at"])
        self.assertIn("processed", str(invalidation))
        bulk_receipt = RosterBulkUpdateReceipt.objects.create(
            event=self.event,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="a" * 64,
            matched_count=1,
            updated_count=1,
            results_revision=self.event.results_revision,
        )
        self.assertIn("roster bulk", str(bulk_receipt))
        group = ParticipantGroup.objects.create(event=self.event, name="Faculty")
        self.assertEqual(str(group), f"Faculty - {self.event.code}")
