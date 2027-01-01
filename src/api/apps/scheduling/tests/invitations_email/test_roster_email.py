from django.test import override_settings

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.invitations_email.fixtures import (
    FRONTEND,
    SENDER,
    RosterInvitationEmailPreviewCase,
)


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL=SENDER)
class RosterEmailTests(RosterInvitationEmailPreviewCase):
    def test_preview_shows_the_first_email_the_send_queues_without_writing(self):
        managed = self.add_person("Kim", managed=True)
        ada = self.add_person("Ada Lovelace", "ada@example.com")
        grace = self.add_person("Grace", "grace@example.com")
        ada_invitation = self.invitation_for(ada)
        ada_invitation.custom_message = "Bring your calendar & <notes>"
        ada_invitation.save(update_fields=["custom_message", "updated_at"])
        before = self.stored_counts()

        preview = self.preview([grace, managed, ada])

        self.assertEqual(self.stored_counts(), before)
        self.assertEqual(preview["willSend"], 2)
        # The send walks the selection in roster order, so Ada (added before
        # Grace) is the first email out; Kim has no address of their own.
        self.assertEqual(preview["sample"], {"name": "Ada Lovelace", "email": "ada@example.com"})
        email = preview["email"]
        self.assertEqual(email["from"], SENDER)
        self.assertEqual(email["replyTo"], "")
        self.assertEqual(email["to"], "Ada Lovelace <ada@example.com>")
        self.assertEqual(email["subject"], "Share your availability for Planning day")
        self.assertEqual(email["attachments"], ["releviz-EMAILPV1-availability.ics"])
        # Ada has a temporary account: her private link page and its instructions.
        preview_link = f"{FRONTEND}/temp-access?code=EMAILPV1&invitation=preview"
        self.assertIn(f"Link: {preview_link}\n", email["text"])
        self.assertIn("please do not forward it", email["text"])
        self.assertNotIn("six-digit", email["text"])
        self.assertIn("Message from organizer:\nBring your calendar & <notes>", email["text"])
        self.assertIn("Bring your calendar &amp; &lt;notes&gt;", email["html"])
        self.assertIn("invitation=preview", email["html"])
        self.assertIn("This private link is only for you", email["html"])
        self.assertNotIn("six-digit", email["html"])
        self.assertTrue(email["html"].lstrip().lower().startswith("<!doctype html"))
        for field in ("text", "html"):
            self.assertNotIn(str(ada_invitation.access_token), email[field])

        self.send([grace, managed, ada])
        self.assert_matches_the_send(email, ada_invitation)

    def test_someone_without_an_invitation_previews_the_account_variant(self):
        member = create_member("joined@example.com", "Joe", "Joined")
        joe = Participant.objects.create(
            event=self.event,
            member=member,
            participant_name="Joe Joined",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        before = self.stored_counts()

        preview = self.preview([joe])

        self.assertEqual(self.stored_counts(), before)
        self.assertFalse(EventInvitation.objects.filter(email="joined@example.com").exists())
        self.assertEqual(preview["sample"], {"name": "Joe Joined", "email": "joined@example.com"})
        email = preview["email"]
        self.assertIn(f"Link: {FRONTEND}/event?code=EMAILPV1&invitation=preview\n", email["text"])
        self.assertIn("Log in or create a Releviz account", email["text"])
        self.assertNotIn("Message from organizer", email["text"])
        self.assertNotIn("private link is only for you", email["html"])

        self.send([joe])
        self.assert_matches_the_send(
            email, EventInvitation.objects.get(event=self.event, email="joined@example.com")
        )
