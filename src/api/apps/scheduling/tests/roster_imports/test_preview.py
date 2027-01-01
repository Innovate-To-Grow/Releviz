from apps.scheduling.models import Event, Weight
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class PreviewTests(RosterImportApiCase):
    def test_model_defaults_match_scaled_event_contract(self):
        self.assertEqual(self.event.status, Event.Status.ACTIVE)
        self.assertEqual(self.event.access_mode, "invite_only")
        self.assertEqual(self.event.meeting_duration_minutes, 30)
        self.assertEqual(self.event.results_revision, 1)
        self.assertNotIn("required", {field.name for field in Weight._meta.fields})

    def test_paste_preview_normalizes_identical_and_conflicting_duplicates(self):
        response = self.paste(
            "name\temail\tgroup\tweight\tincluded\n"
            "Alice\tALICE@example.com\tA\t0.5\tyes\n"
            "Alice\talice@example.com\tA\t0.5\ttrue\n"
            "Bob\tbob@example.com\tB\t1\tyes\n"
            "Robert\tbob@example.com\tB\t0.8\tyes\n"
        )

        self.assertEqual(response.status_code, 201)
        self.assertIn("private", response["Cache-Control"])
        self.assertIn("no-store", response["Cache-Control"])
        import_payload = response.data["import"]
        self.assertEqual(import_payload["selectedWorksheet"], "Pasted data")
        self.assertEqual(
            import_payload["columnMapping"],
            {"name": 0, "email": 1, "group": 2, "weight": 3, "included": 4},
        )
        self.assertEqual(import_payload["summary"]["selected"], 3)
        self.assertEqual(import_payload["summary"]["valid"], 1)
        self.assertEqual(import_payload["summary"]["conflicts"], 2)

        rows = self.client.get(
            f"/events/roster-imports/{import_payload['id']}/rows?code={self.event.code}"
        )
        self.assertEqual(rows.status_code, 200)
        self.assertEqual(rows.data["pagination"]["total"], 4)
        self.assertEqual(rows.data["rows"][0]["email"], "alice@example.com")
        self.assertEqual(rows.data["rows"][1]["duplicate"], "identical")
        self.assertFalse(rows.data["rows"][1]["selected"])
        self.assertEqual(rows.data["rows"][2]["duplicate"], "conflict")
        # A sheet without a phone column still echoes the key on every row.
        self.assertEqual([row["phone"] for row in rows.data["rows"]], ["", "", "", ""])

    def test_phone_column_is_auto_mapped_and_validated(self):
        response = self.paste(
            "name,email,Mobile\n"
            "Valid,valid@example.com,+1 (555) 010-2000\n"
            "Blank,blank@example.com,\n"
            "Short,short@example.com,12345\n"
            "Letters,letters@example.com,555-CALL-NOW\n"
            f"Long,long@example.com,{'1' * 33}\n"
            "Formula,formula@example.com,=CONCAT(5)\n"
        )
        self.assertEqual(response.status_code, 201, response.data)
        import_payload = response.data["import"]
        self.assertEqual(import_payload["columnMapping"], {"name": 0, "email": 1, "phone": 2})
        self.assertEqual(
            import_payload["summary"],
            {
                "total": 6,
                "selected": 6,
                "valid": 2,
                "invalid": 4,
                "conflicts": 0,
                "ready": 2,
                "needsFix": 4,
                "mergedDuplicates": 0,
                "skipped": 0,
            },
        )

        rows = self.client.get(
            f"/events/roster-imports/{import_payload['id']}/rows?code={self.event.code}"
        )
        self.assertEqual(rows.status_code, 200)
        by_email = {row["email"]: row for row in rows.data["rows"]}
        self.assertEqual(by_email["valid@example.com"]["phone"], "+1 (555) 010-2000")
        self.assertEqual(by_email["valid@example.com"]["errors"], [])
        self.assertEqual(by_email["blank@example.com"]["phone"], "")
        self.assertTrue(by_email["blank@example.com"]["valid"])
        self.assertEqual(by_email["short@example.com"]["errors"], ["phone is invalid."])
        self.assertEqual(by_email["letters@example.com"]["errors"], ["phone is invalid."])
        self.assertEqual(
            by_email["long@example.com"]["errors"],
            ["phone is too long (max 32)."],
        )
        self.assertEqual(by_email["long@example.com"]["phone"], "1" * 32)
        self.assertEqual(
            by_email["formula@example.com"]["errors"],
            ["phone cannot contain a formula."],
        )
        self.assertEqual(by_email["formula@example.com"]["phone"], "")

        aliased = self.paste("name,email,phone number\nAda,ada@example.com,555-010-2000\n")
        self.assertEqual(aliased.status_code, 201, aliased.data)
        self.assertEqual(
            aliased.data["import"]["columnMapping"],
            {"name": 0, "email": 1, "phone": 2},
        )
