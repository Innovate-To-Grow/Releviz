from django.test import override_settings
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import EventInvitation
from apps.scheduling.services.invitations import invitation_link
from apps.scheduling.services.invitations.links import preview_invitation_link
from apps.scheduling.tests.invitations_email.fixtures import (
    FRONTEND,
    SENDER,
    RosterInvitationEmailPreviewCase,
)


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL=SENDER)
class AccountLinksTests(RosterInvitationEmailPreviewCase):
    def test_a_full_account_previews_the_account_variant(self):
        create_member("grace@example.com", "Grace", "Hopper")
        grace = self.add_person("Grace Hopper", "grace@example.com")

        email = self.preview([grace])["email"]

        self.assertIn(f"{FRONTEND}/event?code=EMAILPV1&invitation=preview", email["text"])
        self.assertIn("Log in or create a Releviz account", email["text"])
        self.send([grace])
        self.assert_matches_the_send(email, self.invitation_for(grace))

    def test_nobody_to_email_previews_no_email(self):
        ada = self.add_person("Ada", "ada@example.com")
        managed = self.add_person("Kim", managed=True)
        invitation = self.invitation_for(ada)
        invitation.first_sent_at = timezone.now()
        invitation.save(update_fields=["first_sent_at", "updated_at"])

        nobody = self.preview([ada, managed])
        self.assertEqual(nobody["willSend"], 0)
        self.assertIsNone(nobody["email"])
        self.assertIsNone(nobody["sample"])

        # Emailing the already invited again previews their email.
        again = self.preview([ada, managed], resend=True)
        self.assertEqual(again["willSend"], 1)
        self.assertEqual(again["sample"], {"name": "Ada", "email": "ada@example.com"})
        self.assertEqual(again["email"]["to"], "Ada <ada@example.com>")

    def test_links_keep_their_page_and_drop_the_token(self):
        temporary = self.invitation_for(self.add_person("Ada", "ada@example.com"))
        create_member("grace@example.com", "Grace", "Hopper")
        full = self.invitation_for(self.add_person("Grace", "grace@example.com"))
        unlinked = EventInvitation(event=self.event, email="nobody@example.com")
        for invitation, page in ((temporary, "temp-access"), (full, "event"), (unlinked, "event")):
            with self.subTest(email=invitation.email):
                self.assertEqual(
                    preview_invitation_link(invitation),
                    f"{FRONTEND}/{page}?code=EMAILPV1&invitation=preview",
                )
                self.assertEqual(
                    invitation_link(invitation),
                    f"{FRONTEND}/{page}?code=EMAILPV1&invitation={invitation.access_token}",
                )
