import uuid

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class MatchingTests(RosterImportApiCase):
    def test_merge_finds_managed_people_again_by_address_and_name(self):
        added = self.client.post(
            f"/events/participants/managed?code={self.event.code}",
            {
                "name": "Guy No Email",
                "email": "",
                "organizerManaged": True,
                "sendInvitation": False,
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201, added.data)
        guy = Participant.objects.get(event=self.event, organizer_managed=True)
        self.assertEqual(guy.contact_email, "owner@example.com")
        hidden = Participant.objects.create(
            event=self.event,
            member=create_member("hidden-shell@example.com", "Hidden", "Shell"),
            participant_name="Hidden Shell",
            hidden=True,
        )
        hidden.member.contact_emails.all().delete()
        hidden.member.email = ""
        hidden.member.save(update_fields=["email"])
        hidden.organizer_managed = True
        hidden.contact_email = "owner@example.com"
        hidden.save(update_fields=["organizer_managed", "contact_email"])
        member_count = type(self.organizer).objects.count()

        preview = self.paste(
            "name,email,group,phone\n"
            "guy no email,,Team 3,555-010-3000\n"
            "HIDDEN SHELL,owner@example.com,,\n"
        )
        self.assertEqual(preview.status_code, 201, preview.data)
        committed = self.commit(preview.data["import"]["id"], send_invitations=True)
        self.assertEqual(committed.status_code, 201, committed.data)
        self.assertEqual(committed.data["receipt"]["createdCount"], 0)
        self.assertEqual(committed.data["receipt"]["updatedCount"], 2)
        # Restoring someone without an email of their own never invites them.
        self.assertEqual(committed.data["autoInvitedCount"], 0)
        self.assertFalse(EventInvitation.objects.filter(event=self.event).exists())
        self.assertEqual(type(self.organizer).objects.count(), member_count)

        guy.refresh_from_db()
        self.assertEqual(guy.participant_name, "guy no email")
        self.assertEqual(guy.contact_phone, "555-010-3000")
        self.assertEqual(list(guy.groups.values_list("name", flat=True)), ["Team 3"])
        self.assertEqual(guy.version, 2)
        hidden.refresh_from_db()
        self.assertFalse(hidden.hidden)
        self.assertEqual(hidden.participant_name, "HIDDEN SHELL")
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 2)

        # A later cell only adds a group, which alone bumps the version.
        regroup = self.paste("name,email,group\nguy no email,,Team 3; Faculty\n")
        self.assertEqual(self.commit(regroup.data["import"]["id"]).status_code, 201)
        guy.refresh_from_db()
        self.assertEqual(sorted(guy.groups.values_list("name", flat=True)), ["Faculty", "Team 3"])
        self.assertEqual(guy.version, 3)

    def test_rows_for_people_without_an_email_are_deduplicated_by_name(self):
        preview = self.paste(
            "name,email,group\nGuy,,A\nGuy,owner@example.com,A\nPat,,A\npat,,B\n,,C\n"
        )
        self.assertEqual(preview.status_code, 201, preview.data)
        self.assertEqual(
            preview.data["import"]["summary"],
            {
                "total": 5,
                "selected": 4,
                "valid": 1,
                "invalid": 3,
                "conflicts": 2,
                "ready": 1,
                "needsFix": 3,
                "mergedDuplicates": 1,
                "skipped": 0,
            },
        )
        rows = self.client.get(
            f"/events/roster-imports/{preview.data['import']['id']}/rows?code={self.event.code}"
        ).data["rows"]
        # Blank and own-address spellings of one person are one identical row.
        self.assertEqual(
            [(row["name"], row["duplicate"], row["selected"], row["errors"]) for row in rows],
            [
                ("Guy", "unique", True, []),
                ("Guy", "identical", False, []),
                ("Pat", "conflict", True, ["Conflicting duplicate name."]),
                ("pat", "conflict", True, ["Conflicting duplicate name."]),
                ("", "unique", True, ["name is required."]),
            ],
        )

    def test_rows_without_an_email_need_a_verified_address_of_the_organizer(self):
        ContactEmail.objects.create(
            member=self.organizer,
            email_address="alias@example.com",
            email_type="secondary",
            verified=False,
        )
        preview = self.paste("name,email\nAlias Person,alias@example.com\n")
        self.assertEqual(preview.status_code, 201, preview.data)
        rows = self.preview_rows(preview.data["import"]["id"])
        self.assertTrue(rows["Alias Person"]["organizerManaged"])
        self.assertEqual(
            rows["Alias Person"]["errors"],
            ["Verify this address on your account before using it for someone without an email."],
        )

        ContactEmail.objects.filter(member=self.organizer).update(verified=False)
        preview = self.paste("name,email\nGuy No Email,\n")
        self.assertEqual(preview.status_code, 201, preview.data)
        rows = self.preview_rows(preview.data["import"]["id"])
        self.assertFalse(rows["Guy No Email"]["organizerManaged"])
        self.assertEqual(rows["Guy No Email"]["errors"], ["email is required."])
