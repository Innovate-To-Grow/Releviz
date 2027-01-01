from django.utils import timezone

from apps.scheduling.models import Event, RosterImportBatch, RosterImportRow
from apps.scheduling.payloads import roster as roster_payloads
from apps.scheduling.services import roster_imports
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class PreviewTests(RosterImportDatabaseEdgeCase):
    def test_closed_event_can_cancel_preview_but_cannot_mutate_or_commit_it(self):
        batch = self.preview()
        self.event.status = Event.Status.CLOSED
        self.event.closed_at = timezone.now()
        self.event.save(update_fields=["status", "closed_at", "updated_at"])

        updated = self.client.put(
            f"/events/roster-imports/{batch.pk}?code={self.event.code}",
            {"headerRow": 1},
            format="json",
        )
        self.assertEqual(updated.status_code, 409)
        committed = self.commit(batch)
        self.assertEqual(committed.status_code, 409)

        canceled = self.client.delete(f"/events/roster-imports/{batch.pk}?code={self.event.code}")
        self.assertEqual(canceled.status_code, 200)
        batch.refresh_from_db()
        self.assertEqual(batch.status, RosterImportBatch.Status.CANCELED)

    def test_preview_update_validation_and_no_selected_worksheet(self):
        batch = self.preview()
        batch.selected_worksheet = ""
        batch.save(update_fields=["selected_worksheet", "updated_at"])
        roster_imports.normalize_import_batch(batch)
        batch.refresh_from_db()
        self.assertEqual(batch.summary["total"], 0)
        with self.assertRaisesMessage(roster_imports.RosterImportError, "Select a worksheet"):
            roster_imports.update_roster_import(batch=batch, data={"headerRow": 1})

        batch = self.preview()
        cases = [
            ({"worksheet": "missing"}, "worksheet was not found"),
            ({"headerRow": True}, "positive integer"),
            ({"headerRow": 0}, "positive integer"),
            ({"headerRow": 999}, "does not identify"),
            ({"columnMapping": []}, "must be an object"),
            ({"columnMapping": {"unknown": 0}}, "Unknown mapped field"),
            ({"columnMapping": {"name": 0}}, "include name and email"),
            ({"columnMapping": {"name": 0, "email": 0}}, "different column"),
            ({"columnMapping": {"name": True, "email": 1}}, "identify a column"),
            ({"defaults": []}, "defaults must be an object"),
        ]
        for data, message in cases:
            with (
                self.subTest(data=data),
                self.assertRaisesMessage(roster_imports.RosterImportError, message),
            ):
                roster_imports.update_roster_import(batch=batch, data=data)

        refreshed = roster_imports.update_roster_import(
            batch=batch,
            data={"worksheet": "Pasted data", "headerRow": 1},
        )
        self.assertEqual(refreshed.column_mapping, {"name": 0, "email": 1})

        header_only = self.preview("name,email")
        self.assertEqual(header_only.summary["total"], 0)

        ghost = self.preview("name,email\nGhost,ghost-edge@example.com")
        ghost.worksheets = [{"name": "Ghost", "headers": ["name", "email"]}]
        ghost.save(update_fields=["worksheets", "updated_at"])
        with self.assertRaisesMessage(roster_imports.RosterImportError, "no non-empty rows"):
            roster_imports.update_roster_import(batch=ghost, data={"worksheet": "Ghost"})

        payload_batch = self.preview("name,email\nPayload,payload-edge@example.com")
        payload_batch.rows.filter(row_number=1).delete()
        payload = roster_payloads.roster_import_payload(payload_batch)
        self.assertEqual(payload["headers"], ["name", "email"])
        row_payload = roster_payloads.roster_import_row_payload(
            RosterImportRow(row_number=2, name="Payload", phone="555-010-2000")
        )
        self.assertEqual(row_payload["phone"], "555-010-2000")
        # Without the organizer's addresses a blank email is just missing.
        self.assertFalse(row_payload["organizerManaged"])
        self.assertEqual(
            list(row_payload),
            [
                "id",
                "rowNumber",
                "name",
                "email",
                "organizerManaged",
                "phone",
                "group",
                "weight",
                "included",
                "selected",
                "valid",
                "duplicate",
                "errors",
            ],
        )
