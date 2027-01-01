from apps.scheduling.models import EventInvitation, Participant, UserEvent, Weight
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class WithoutEmailTests(RosterImportApiCase):
    def test_rows_without_their_own_email_become_organizer_managed_people(self):
        preview = self.paste(
            "name,email,group,phone\n"
            "Guy No Email,,Faculty,555-010-1000\n"
            "Owner Twin,owner@example.com,,\n"
            "Owner Other,OWNER@example.com,ALL,555-010-2000\n"
            "Ada,ada@example.com,,\n"
        )
        self.assertEqual(preview.status_code, 201, preview.data)
        import_id = preview.data["import"]["id"]
        self.assertEqual(
            preview.data["import"]["summary"],
            {
                "total": 4,
                "selected": 4,
                "valid": 4,
                "invalid": 0,
                "conflicts": 0,
                "ready": 4,
                "needsFix": 0,
                "mergedDuplicates": 0,
                "skipped": 0,
            },
        )
        rows = self.preview_rows(import_id)
        self.assertEqual(
            {name: (row["email"], row["organizerManaged"]) for name, row in rows.items()},
            {
                "Guy No Email": ("", True),
                "Owner Twin": ("owner@example.com", True),
                "Owner Other": ("owner@example.com", True),
                "Ada": ("ada@example.com", False),
            },
        )
        self.assertTrue(all(row["valid"] and not row["errors"] for row in rows.values()))

        committed = self.commit(import_id, send_invitations=True)
        self.assertEqual(committed.status_code, 201, committed.data)
        self.assertEqual(committed.data["receipt"]["createdCount"], 4)
        # Only the person with an address of their own is invited.
        self.assertEqual(committed.data["autoInvitedCount"], 1)
        self.assertEqual(
            list(EventInvitation.objects.filter(event=self.event).values_list("email", flat=True)),
            ["ada@example.com"],
        )
        # The organizer never becomes a participant of their own event.
        self.assertFalse(
            Participant.objects.filter(event=self.event, member=self.organizer).exists()
        )
        self.assertEqual(
            list(
                UserEvent.objects.filter(member=self.organizer, event=self.event).values_list(
                    "role", flat=True
                )
            ),
            ["organizer"],
        )
        dashboard = self.client.get("/dashboard/events")
        self.assertEqual([event["code"] for event in dashboard.data["organized"]], ["ROSTER01"])
        self.assertEqual(dashboard.data["participating"], [])

        managed = {
            participant.participant_name: participant
            for participant in Participant.objects.filter(event=self.event, organizer_managed=True)
        }
        self.assertEqual(set(managed), {"Guy No Email", "Owner Twin", "Owner Other"})
        for participant in managed.values():
            self.assertEqual(participant.contact_email, "owner@example.com")
            self.assertEqual(participant.member.email, "")
            self.assertEqual(participant.member.access_level, "temporary")
            self.assertFalse(participant.member.has_usable_password())
            self.assertFalse(participant.member.contact_emails.exists())
            self.assertTrue(
                UserEvent.objects.filter(
                    member=participant.member, event=self.event, role="participant"
                ).exists()
            )
        self.assertEqual(managed["Guy No Email"].contact_phone, "555-010-1000")
        self.assertEqual(
            list(managed["Guy No Email"].groups.values_list("name", flat=True)), ["Faculty"]
        )
        self.assertTrue(managed["Owner Other"].all_groups)
        self.assertTrue(
            Weight.objects.filter(participant=managed["Guy No Email"], weight=1.0).exists()
        )

        roster = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(roster.status_code, 200, roster.data)
        by_name = {row["name"]: row for row in roster.data["participants"]}
        for name in managed:
            self.assertTrue(by_name[name]["organizerManaged"])
            self.assertTrue(by_name[name]["canOrganizerEditAvailability"])
            self.assertEqual(by_name[name]["invitationStatus"], "not_sent")
        self.assertFalse(by_name["Ada"]["organizerManaged"])
