from apps.scheduling.tests.roster_group_imports.fixtures import (
    GROUP_TOO_LONG,
    LONG_TOKEN,
    RosterGroupImportTestCase,
    group_names,
)


class RosterImportGroupDuplicateTests(RosterGroupImportTestCase):
    def test_duplicate_rows_are_identical_and_union_their_group_cells(self):
        preview = self.paste(
            "name\temail\tgroup\n"
            "Dup\tdup@example.com\tA; B\n"
            "Dup\tdup@example.com\tB; A\n"
            "Same\tsame@example.com\ta; b\n"
            "Same\tsame@example.com\tA; B\n"
            "Twin\ttwin@example.com\tA; B\n"
            "Twin\ttwin@example.com\tA; B\n"
            "Many\tmany@example.com\tFaculty\n"
            "Many\tmany@example.com\tTeam 3, all\n"
            "Many\tmany@example.com\t\n"
            "Many\tmany@example.com\tfaculty; Guests\n"
            "Other\tother@example.com\tA\n"
            "Other Renamed\tother@example.com\tB\n"
        )
        self.assertEqual(
            preview.data["import"]["summary"],
            {
                "total": 12,
                "selected": 6,
                "valid": 4,
                "invalid": 2,
                "conflicts": 2,
                "ready": 4,
                "needsFix": 2,
                "mergedDuplicates": 6,
                "skipped": 0,
            },
        )
        rows = self.rows(preview.data["import"]["id"])
        # The same person listed under several groups is one row in every
        # group: the first row keeps the union in first-seen order and case,
        # the rest are deselected as identical.
        for first, second, merged in ((0, 2, "A; B"), (2, 4, "a; b"), (4, 6, "A; B")):
            with self.subTest(rows=(first, second)):
                self.assertEqual(
                    [row["duplicate"] for row in rows[first:second]], ["unique", "identical"]
                )
                self.assertEqual(rows[first]["group"], merged)
                self.assertTrue(rows[first]["selected"])
                self.assertFalse(rows[first + 1]["selected"])
                self.assertEqual([row["errors"] for row in rows[first:second]], [[], []])
        # A deselected row keeps the cell it was pasted with.
        self.assertEqual([row["group"] for row in rows[1:6:2]], ["B; A", "A; B", "A; B"])
        self.assertEqual(rows[6]["group"], "ALL; Faculty; Team 3; Guests")
        self.assertEqual(
            [(row["selected"], row["duplicate"]) for row in rows[6:10]],
            [(True, "unique"), (False, "identical"), (False, "identical"), (False, "identical")],
        )
        self.assertEqual(
            [row["group"] for row in rows[7:10]], ["ALL; Team 3", "", "faculty; Guests"]
        )
        # Rows that differ in anything else are still a conflict to resolve.
        self.assertEqual([row["duplicate"] for row in rows[10:]], ["conflict", "conflict"])
        self.assertEqual([row["group"] for row in rows[10:]], ["A", "B"])
        for row in rows[10:]:
            self.assertTrue(row["selected"])
            self.assertEqual(row["errors"], ["Conflicting duplicate email."])

        committed = self.commit(preview.data["import"]["id"])
        self.assertEqual(committed.status_code, 409, committed.data)
        resolved = self.update(
            preview.data["import"]["id"],
            {"rowUpdates": [{"id": rows[11]["id"], "selected": False}]},
        )
        self.assertEqual(resolved.status_code, 200, resolved.data)
        committed = self.commit(preview.data["import"]["id"])
        self.assertEqual(committed.status_code, 201, committed.data)
        self.assertEqual(committed.data["receipt"]["createdCount"], 5)
        many = self.participant("many@example.com")
        self.assertTrue(many.all_groups)
        self.assertEqual(group_names(many), ["Faculty", "Guests", "Team 3"])
        # The earlier rows created "A" and "B", which "a; b" reuses.
        self.assertEqual(group_names(self.participant("same@example.com")), ["A", "B"])

    def test_editing_the_surviving_row_is_not_undone_by_its_deselected_duplicates(self):
        preview = self.paste(
            "name\temail\tgroup\nDup\tdup@example.com\tA\nDup\tdup@example.com\tB\n"
        )
        import_id = preview.data["import"]["id"]
        first, second = self.rows(import_id)
        self.assertEqual((first["group"], second["group"]), ("A; B", "B"))
        self.assertEqual((first["selected"], second["selected"]), (True, False))

        # Only selected rows take part in the union, so the edit stands.
        edited = self.update(import_id, {"rowUpdates": [{"id": first["id"], "group": "C"}]})
        self.assertEqual(edited.status_code, 200, edited.data)
        first, second = self.rows(import_id)
        self.assertEqual((first["group"], second["group"]), ("C", "B"))
        self.assertEqual([row["duplicate"] for row in (first, second)], ["unique", "identical"])

        # Selecting the duplicate again folds its cell back into the survivor.
        reselected = self.update(
            import_id, {"rowUpdates": [{"id": second["id"], "selected": True}]}
        )
        self.assertEqual(reselected.status_code, 200, reselected.data)
        first, second = self.rows(import_id)
        self.assertEqual((first["group"], second["group"]), ("C; B", "B"))
        self.assertEqual((first["selected"], second["selected"]), (True, False))

    def test_duplicates_whose_cells_cannot_merge_stay_conflicts(self):
        half = "; ".join(f"g{index:03d}" for index in range(1, 61))
        other_half = "; ".join(f"g{index:03d}" for index in range(41, 101))
        preview = self.paste(
            "name\temail\tgroup\n"
            f"Long\tlong@example.com\t{LONG_TOKEN}\n"
            f"Long\tlong@example.com\t{LONG_TOKEN}\n"
            f"Wide\twide@example.com\t{half}\n"
            f"Wide\twide@example.com\t{other_half}\n"
            f"Wider\twider@example.com\t{half}\n"
            f"Wider\twider@example.com\t{other_half}; g101\n"
            f"Bad\tbad@example.com\t{LONG_TOKEN}\n"
            "Bad\tbad@example.com\tFaculty\n"
        )
        self.assertEqual(
            preview.data["import"]["summary"],
            {
                "total": 8,
                "selected": 6,
                "valid": 1,
                "invalid": 5,
                "conflicts": 4,
                "ready": 1,
                "needsFix": 5,
                "mergedDuplicates": 2,
                "skipped": 0,
            },
        )
        rows = self.rows(preview.data["import"]["id"])
        # Byte-identical cells collapse without being parsed, so a cell that
        # does not parse still leaves one selected row carrying its own error.
        self.assertEqual([row["duplicate"] for row in rows[:2]], ["unique", "identical"])
        self.assertEqual([row["group"] for row in rows[:2]], [LONG_TOKEN] * 2)
        self.assertEqual([row["selected"] for row in rows[:2]], [True, False])
        for row in rows[:2]:
            self.assertEqual(row["errors"], [GROUP_TOO_LONG])
        # A union that fits one cell merges; one that would not fit conflicts.
        self.assertEqual([row["duplicate"] for row in rows[2:4]], ["unique", "identical"])
        self.assertEqual(rows[2]["group"], "; ".join(f"g{index:03d}" for index in range(1, 101)))
        self.assertEqual([row["duplicate"] for row in rows[4:6]], ["conflict", "conflict"])
        self.assertEqual([row["group"] for row in rows[4:6]], [half, f"{other_half}; g101"])
        for row in rows[4:6]:
            self.assertEqual(row["errors"], ["Conflicting duplicate email."])
        # Differing cells of which one does not parse cannot be merged either;
        # each row keeps its own error next to the typed cell.
        self.assertEqual([row["duplicate"] for row in rows[6:]], ["conflict", "conflict"])
        self.assertEqual([row["group"] for row in rows[6:]], [LONG_TOKEN, "Faculty"])
        self.assertEqual(rows[6]["errors"], [GROUP_TOO_LONG, "Conflicting duplicate email."])
        self.assertEqual(rows[7]["errors"], ["Conflicting duplicate email."])
