from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class MappingTests(RosterImportApiCase):
    def test_explicit_phone_mapping_and_row_phone_edits(self):
        response = self.paste("Person,Address,Contact\nAda,ada@example.com,12\n")
        self.assertEqual(response.status_code, 201, response.data)
        import_id = response.data["import"]["id"]
        self.assertNotIn("phone", response.data["import"]["columnMapping"])

        clashed = self.client.put(
            f"/events/roster-imports/{import_id}?code={self.event.code}",
            {"columnMapping": {"name": "Person", "email": "Address", "phone": "Address"}},
            format="json",
        )
        self.assertEqual(clashed.status_code, 400)
        self.assertEqual(clashed.data["error"], "Each mapped field must use a different column.")

        mapped = self.client.put(
            f"/events/roster-imports/{import_id}?code={self.event.code}",
            {"columnMapping": {"name": "Person", "email": "Address", "phone": "Contact"}},
            format="json",
        )
        self.assertEqual(mapped.status_code, 200, mapped.data)
        self.assertEqual(
            mapped.data["import"]["columnMapping"],
            {"name": 0, "email": 1, "phone": 2},
        )
        self.assertEqual(mapped.data["import"]["summary"]["invalid"], 1)
        rows = self.client.get(f"/events/roster-imports/{import_id}/rows?code={self.event.code}")
        row = rows.data["rows"][0]
        self.assertEqual(row["phone"], "12")
        self.assertEqual(row["errors"], ["phone is invalid."])

        def update_row(**fields):
            updated = self.client.put(
                f"/events/roster-imports/{import_id}?code={self.event.code}",
                {"rowUpdates": [{"id": row["id"], **fields}]},
                format="json",
            )
            self.assertEqual(updated.status_code, 200, updated.data)
            rows = self.client.get(
                f"/events/roster-imports/{import_id}/rows?code={self.event.code}"
            )
            return updated.data["import"]["summary"], rows.data["rows"][0]

        summary, fixed = update_row(phone=" 555.010.2000 ")
        self.assertEqual(summary["valid"], 1)
        self.assertEqual(fixed["phone"], "555.010.2000")
        self.assertEqual(fixed["errors"], [])

        summary, untouched = update_row(group="Team")
        self.assertEqual(summary["valid"], 1)
        self.assertEqual(untouched["phone"], "555.010.2000")

        summary, too_long = update_row(name="", phone="1" * 33)
        self.assertEqual(summary["invalid"], 1)
        self.assertEqual(too_long["phone"], "1" * 32)
        self.assertEqual(
            too_long["errors"],
            ["name is required.", "phone is too long (max 32)."],
        )

        summary, cleared = update_row(name="Ada", phone=None)
        self.assertEqual(summary["valid"], 1)
        self.assertEqual(cleared["phone"], "")
        self.assertEqual(cleared["errors"], [])

    def test_duplicate_rows_compare_phones(self):
        response = self.paste(
            "name,email,phone\n"
            "Alice,alice@example.com,555-010-1000\n"
            "Alice,alice@example.com,555-010-2000\n"
            "Bob,bob@example.com,555-010-3000\n"
            "Bob,bob@example.com,555-010-3000\n"
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(
            response.data["import"]["summary"],
            {
                "total": 4,
                "selected": 3,
                "valid": 1,
                "invalid": 2,
                "conflicts": 2,
                "ready": 1,
                "needsFix": 2,
                "mergedDuplicates": 1,
                "skipped": 0,
            },
        )
        rows = self.client.get(
            f"/events/roster-imports/{response.data['import']['id']}/rows?code={self.event.code}"
        )
        statuses = [(row["duplicate"], row["selected"], row["errors"]) for row in rows.data["rows"]]
        self.assertEqual(
            statuses,
            [
                ("conflict", True, ["Conflicting duplicate email."]),
                ("conflict", True, ["Conflicting duplicate email."]),
                ("unique", True, []),
                ("identical", False, []),
            ],
        )

    def test_column_mapping_formula_rejection_and_manual_row_correction(self):
        response = self.paste(
            'Person,Address,Priority\nFormula User,=LOWER("USER@EXAMPLE.COM"),0.2\n'
        )
        self.assertEqual(response.status_code, 201)
        import_id = response.data["import"]["id"]

        mapped = self.client.put(
            f"/events/roster-imports/{import_id}?code={self.event.code}",
            {
                "columnMapping": {"name": "Person", "email": "Address", "weight": 2},
                "defaults": {"included": True},
            },
            format="json",
        )
        self.assertEqual(mapped.status_code, 200)
        rows = self.client.get(f"/events/roster-imports/{import_id}/rows?code={self.event.code}")
        self.assertIn("formula", " ".join(rows.data["rows"][0]["errors"]).lower())

        corrected = self.client.put(
            f"/events/roster-imports/{import_id}?code={self.event.code}",
            {
                "rowUpdates": [
                    {
                        "id": rows.data["rows"][0]["id"],
                        "email": "user@example.com",
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(corrected.status_code, 200)
        self.assertEqual(corrected.data["import"]["summary"]["valid"], 1)
