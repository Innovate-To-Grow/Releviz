import uuid
from unittest.mock import patch

from apps.scheduling.services import roster_imports
from apps.scheduling.services.import_rows import edits
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class RowsTests(RosterImportDatabaseEdgeCase):
    def test_row_update_validation_and_every_editable_field(self):
        batch = self.preview()
        row = batch.rows.get(row_number=2)
        for updates, message in [
            ({"rowUpdates": {}}, "must be an array"),
            ({"rowUpdates": [{"id": str(row.pk)}, {"id": str(row.pk)}]}, "unique id"),
            ({"rowUpdates": [{"id": str(uuid.uuid4())}]}, "does not belong"),
            ({"rowUpdates": [{"id": str(row.pk), "weight": "bad"}]}, "between 0 and 1"),
            ({"rowUpdates": [{"id": str(row.pk), "weight": -1}]}, "between 0 and 1"),
            ({"rowUpdates": [{"id": str(row.pk), "included": "maybe"}]}, "true or false"),
            ({"rowUpdates": [{"id": str(row.pk), "selected": "maybe"}]}, "true or false"),
        ]:
            with (
                self.subTest(updates=updates),
                self.assertRaisesMessage(roster_imports.RosterImportError, message),
            ):
                roster_imports.update_roster_import(batch=batch, data=updates)

        with (
            patch.object(edits, "MAX_ROSTER_ROWS", 1),
            self.assertRaisesMessage(roster_imports.RosterImportError, "at most 1"),
        ):
            roster_imports.update_roster_import(
                batch=batch,
                data={"rowUpdates": [{"id": str(row.pk)}, {"id": str(uuid.uuid4())}]},
            )

        updated = roster_imports.update_roster_import(
            batch=batch,
            data={
                "rowUpdates": [
                    {
                        "id": str(row.pk),
                        "name": " Grace ",
                        "email": " GRACE-EDGE@EXAMPLE.COM ",
                        "phone": " +1 (555) 010-2000 ",
                        "groupName": " Faculty ",
                        "weight": "0.3",
                        "included": "false",
                        "selected": "true",
                    }
                ]
            },
        )
        edited = updated.rows.get(pk=row.pk)
        self.assertEqual(edited.name, "Grace")
        self.assertEqual(edited.email, "grace-edge@example.com")
        self.assertEqual(edited.phone, "+1 (555) 010-2000")
        self.assertEqual(edited.group_name, "Faculty")
        self.assertEqual(edited.weight, 0.3)
        self.assertFalse(edited.included)
        self.assertEqual(edited.validation_errors, [])
        # A bad phone flags the row instead of raising, and edits that leave the
        # phone out keep it.
        roster_imports.update_roster_import(
            batch=batch,
            data={"rowUpdates": [{"id": str(row.pk), "phone": "555-CALL-NOW"}]},
        )
        flagged = batch.rows.get(pk=row.pk)
        self.assertEqual(flagged.phone, "555-CALL-NOW")
        self.assertEqual(flagged.validation_errors, ["phone is invalid."])
        roster_imports.update_roster_import(
            batch=batch,
            data={"rowUpdates": [{"id": str(row.pk), "name": "Grace Hopper"}]},
        )
        self.assertEqual(batch.rows.get(pk=row.pk).phone, "555-CALL-NOW")
        batch.refresh_from_db()
        self.assertEqual(batch.summary["invalid"], 1)

        # Clear the bad phone so only the group cell decides the row's errors below.
        roster_imports.update_roster_import(
            batch=batch, data={"rowUpdates": [{"id": str(row.pk), "phone": ""}]}
        )
        self.assertEqual(batch.rows.get(pk=row.pk).validation_errors, [])

        # A multi-group cell is stored canonically; ``group`` wins over
        # ``groupName``; a null cell clears it; an unparseable cell is kept as
        # typed and flags the row.
        for item, expected_cell, expected_errors in [
            ({"group": " all ; Team ; team ", "groupName": "ignored"}, "ALL; Team", []),
            ({"groupName": None}, "", []),
            ({"group": "A; " + "x" * 101}, "A; " + "x" * 101, ["group is too long (max 100)."]),
        ]:
            with self.subTest(item=item):
                roster_imports.update_roster_import(
                    batch=batch, data={"rowUpdates": [{"id": str(row.pk), **item}]}
                )
                row.refresh_from_db()
                self.assertEqual(row.group_name, expected_cell)
                self.assertEqual(row.validation_errors, expected_errors)

        two_rows = self.preview(
            "name,email\nOne,one-update-cap@example.com\nTwo,two-update-cap@example.com"
        )
        one_row = two_rows.rows.get(row_number=2)
        with (
            patch.object(edits, "MAX_ROSTER_ROWS", 1),
            self.assertRaisesMessage(roster_imports.RosterImportError, "at most 1 valid"),
        ):
            roster_imports.update_roster_import(
                batch=two_rows,
                data={"rowUpdates": [{"id": str(one_row.pk), "name": "Still valid"}]},
            )
