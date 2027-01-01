from apps.scheduling.models import RosterImportRow
from apps.scheduling.tests.roster_group_imports.fixtures import (
    GROUP_TOO_LONG,
    LONG_TOKEN,
    MANY_NAMES,
    RosterGroupImportTestCase,
    event_group_names,
    group_names,
)


class RosterImportGroupPreviewTests(RosterGroupImportTestCase):
    def test_mapped_group_cells_are_stored_in_canonical_form(self):
        preview = self.paste(
            "name\temail\tgroup\n"
            "Alice\talice@example.com\tall; a ; B; a\n"
            "Bob\tbob@example.com\tALL\n"
            "Cara\tcara@example.com\t\n"
            f"Dan\tdan@example.com\t{MANY_NAMES}\n"
            f"Eve\teve@example.com\t{LONG_TOKEN}\n"
        )
        self.assertEqual(
            preview.data["import"]["columnMapping"], {"name": 0, "email": 1, "group": 2}
        )
        self.assertEqual(
            preview.data["import"]["summary"],
            {
                "total": 5,
                "selected": 5,
                "valid": 4,
                "invalid": 1,
                "conflicts": 0,
                "ready": 4,
                "needsFix": 1,
                "mergedDuplicates": 0,
                "skipped": 0,
            },
        )

        rows = self.rows(preview.data["import"]["id"])
        by_email = {row["email"]: row for row in rows}
        self.assertEqual(by_email["alice@example.com"]["group"], "ALL; a; B")
        self.assertEqual(by_email["alice@example.com"]["errors"], [])
        self.assertEqual(by_email["bob@example.com"]["group"], "ALL")
        self.assertEqual(by_email["cara@example.com"]["group"], "")
        self.assertTrue(by_email["cara@example.com"]["valid"])
        # A long cell made of short names is fine: the limit is per name.
        self.assertGreater(len(MANY_NAMES), 100)
        self.assertEqual(by_email["dan@example.com"]["group"], MANY_NAMES)
        self.assertEqual(by_email["dan@example.com"]["errors"], [])
        self.assertTrue(by_email["dan@example.com"]["valid"])
        # A single name over the limit keeps the typed cell next to its error.
        self.assertEqual(by_email["eve@example.com"]["group"], LONG_TOKEN)
        self.assertEqual(by_email["eve@example.com"]["errors"], [GROUP_TOO_LONG])
        self.assertFalse(by_email["eve@example.com"]["valid"])
        stored = RosterImportRow.objects.get(email="dan@example.com")
        self.assertEqual(stored.group_name, MANY_NAMES)

    def test_default_group_is_normalized_and_applied_to_unmapped_rows(self):
        preview = self.paste("name,email\nAlice,alice@example.com\nBob,bob@example.com\n")
        import_id = preview.data["import"]["id"]
        self.assertEqual(preview.data["import"]["defaults"]["group"], "")
        self.assertEqual(self.rows(import_id)[0]["group"], "")

        updated = self.update(import_id, {"defaults": {"group": " Faculty ; all "}})
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(
            updated.data["import"]["defaults"],
            {"group": "ALL; Faculty", "weight": 1.0, "included": True},
        )
        self.assertEqual(updated.data["import"]["summary"]["valid"], 2)
        self.assertEqual([row["group"] for row in self.rows(import_id)], ["ALL; Faculty"] * 2)

        # ``groupName`` is accepted as an alias for the default group.
        aliased = self.update(import_id, {"defaults": {"groupName": "Guests"}})
        self.assertEqual(aliased.status_code, 200, aliased.data)
        self.assertEqual(aliased.data["import"]["defaults"]["group"], "Guests")
        self.assertEqual([row["group"] for row in self.rows(import_id)], ["Guests"] * 2)

        too_long = self.update(import_id, {"defaults": {"group": LONG_TOKEN}})
        self.assertEqual(too_long.status_code, 400)
        self.assertEqual(too_long.data, {"error": f"defaults.{GROUP_TOO_LONG}"})
        # The rejected default left the preview as it was.
        self.assertEqual([row["group"] for row in self.rows(import_id)], ["Guests"] * 2)

    def test_row_updates_normalize_group_cells_and_report_long_names(self):
        preview = self.paste("name,email\nAlice,alice@example.com\nBob,bob@example.com\n")
        import_id = preview.data["import"]["id"]
        alice, bob = self.rows(import_id)

        normalized = self.update(
            import_id,
            {
                "rowUpdates": [
                    {"id": alice["id"], "group": "b; a"},
                    {"id": bob["id"], "groupName": LONG_TOKEN},
                ]
            },
        )
        self.assertEqual(normalized.status_code, 200, normalized.data)
        self.assertEqual(
            normalized.data["import"]["summary"],
            {
                "total": 2,
                "selected": 2,
                "valid": 1,
                "invalid": 1,
                "conflicts": 0,
                "ready": 1,
                "needsFix": 1,
                "mergedDuplicates": 0,
                "skipped": 0,
            },
        )
        alice, bob = self.rows(import_id)
        self.assertEqual(alice["group"], "b; a")
        self.assertTrue(alice["valid"])
        self.assertEqual(bob["group"], LONG_TOKEN)
        self.assertFalse(bob["valid"])
        self.assertEqual(bob["errors"], [GROUP_TOO_LONG])

        # A null cell clears the group and the error along with it; a row
        # update that does not mention the group leaves it alone.
        cleared = self.update(
            import_id,
            {
                "rowUpdates": [
                    {"id": bob["id"], "group": None},
                    {"id": alice["id"], "name": "Alice Renamed"},
                ]
            },
        )
        self.assertEqual(cleared.status_code, 200, cleared.data)
        self.assertEqual(cleared.data["import"]["summary"]["valid"], 2)
        alice, bob = self.rows(import_id)
        self.assertEqual(bob["group"], "")
        self.assertEqual(bob["errors"], [])
        self.assertEqual(alice["name"], "Alice Renamed")
        self.assertEqual(alice["group"], "b; a")

    def test_mapped_group_cells_split_on_commas_as_well_as_semicolons(self):
        preview = self.paste(
            "name\temail\tgroup\n"
            "Alice\talice@example.com\tFaculty, Team 3\n"
            "Bob\tbob@example.com\tA; B, c ,all\n"
            "Cara\tcara@example.com\t , ; \n"
        )
        self.assertEqual(preview.data["import"]["summary"]["valid"], 3)
        by_email = {row["email"]: row for row in self.rows(preview.data["import"]["id"])}
        self.assertEqual(by_email["alice@example.com"]["group"], "Faculty; Team 3")
        self.assertEqual(by_email["bob@example.com"]["group"], "ALL; A; B; c")
        self.assertEqual(by_email["cara@example.com"]["group"], "")

        committed = self.commit(preview.data["import"]["id"])
        self.assertEqual(committed.status_code, 201, committed.data)
        self.assertEqual(event_group_names(self.event), ["A", "B", "c", "Faculty", "Team 3"])
        self.assertEqual(group_names(self.participant("alice@example.com")), ["Faculty", "Team 3"])
        bob = self.participant("bob@example.com")
        self.assertTrue(bob.all_groups)
        self.assertEqual(group_names(bob), ["A", "B", "c"])

    def test_mapped_group_formula_cell_is_reported(self):
        preview = self.paste("name,email,group\nFormula,formula@example.com,=SUM(A1)\n")
        self.assertEqual(preview.data["import"]["summary"]["invalid"], 1)
        row = self.rows(preview.data["import"]["id"])[0]
        self.assertEqual(row["errors"], ["group cannot contain a formula."])
        self.assertFalse(row["valid"])
