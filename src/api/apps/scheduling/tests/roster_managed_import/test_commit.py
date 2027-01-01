from apps.authn.models import ContactEmail
from apps.scheduling.models import Participant, RosterImportBatch
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class CommitTests(RosterImportApiCase):
    def test_commit_refuses_rows_whose_address_changed_since_the_preview(self):
        for pasted in ("name,email\nGuy No Email,\n", "name,email\nOwner Row,owner@example.com\n"):
            with self.subTest(pasted=pasted):
                ContactEmail.objects.filter(member=self.organizer).update(verified=True)
                preview = self.paste(pasted)
                self.assertEqual(preview.data["import"]["summary"]["valid"], 1)
                ContactEmail.objects.filter(member=self.organizer).update(verified=False)
                refused = self.commit(preview.data["import"]["id"])
                self.assertEqual(refused.status_code, 409, refused.data)
                self.assertEqual(
                    refused.data["error"],
                    "Your email addresses changed after this preview was made. "
                    "Review the rows again before importing.",
                )
                self.assertEqual(
                    RosterImportBatch.objects.get(pk=preview.data["import"]["id"]).status,
                    RosterImportBatch.Status.PREVIEW,
                )
        self.assertFalse(Participant.objects.filter(event=self.event).exists())

        alias = ContactEmail.objects.create(
            member=self.organizer,
            email_address="alias@example.com",
            email_type="secondary",
            verified=True,
        )
        ContactEmail.objects.filter(member=self.organizer).update(verified=True)
        preview = self.paste("name,email\nGuy,\nGuy,alias@example.com\n")
        self.assertEqual(preview.data["import"]["summary"]["valid"], 2)
        # The blank row now files under the alias, where the other row already is.
        ContactEmail.objects.filter(member=self.organizer).exclude(pk=alias.pk).update(
            email_type="secondary"
        )
        ContactEmail.objects.filter(pk=alias.pk).update(email_type="primary")
        clashed = self.commit(preview.data["import"]["id"])
        self.assertEqual(clashed.status_code, 409, clashed.data)
        self.assertEqual(
            clashed.data["error"], "Two selected rows describe the same person without an email."
        )
        self.assertFalse(Participant.objects.filter(event=self.event).exists())

    def test_rebuild_replaces_managed_people_with_the_imported_ones(self):
        first = self.paste("name,email\nGuy No Email,\n")
        self.assertEqual(self.commit(first.data["import"]["id"]).status_code, 201)
        old_member = Participant.objects.get(event=self.event).member_id
        rebuilt = self.paste("name,email\nGuy No Email,\n")
        response = self.commit(
            rebuilt.data["import"]["id"], mode="rebuild", confirmation=self.event.code
        )
        self.assertEqual(response.status_code, 201, response.data)
        participant = Participant.objects.get(event=self.event)
        self.assertTrue(participant.organizer_managed)
        self.assertNotEqual(participant.member_id, old_member)
        self.assertFalse(type(self.organizer).objects.filter(pk=old_member).exists())
