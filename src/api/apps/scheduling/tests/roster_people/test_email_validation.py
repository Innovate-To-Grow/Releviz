from django.test import override_settings
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.services.roster.people import (
    EMAIL_LOCKED_MESSAGE,
    OWN_ADDRESS_MESSAGE,
    OWN_ROW_EMAIL_MESSAGE,
)
from apps.scheduling.services.roster.retirement import EMAIL_SENDING_MESSAGE
from apps.scheduling.tests.roster_people.fixtures import ORGANIZER_EMAIL, RosterPeopleTestCase


class EmailValidationTests(RosterPeopleTestCase):
    def test_invalid_addresses_are_refused(self):
        ada = self.add_person("Ada", "ada@example.com")
        for value, message in (
            ("", "Email is required."),
            (None, "Email is required."),
            ("not-an-address", "Enter a valid email address."),
            (f"{'a' * 250}@example.com", "Email is too long (max 254)."),
        ):
            with self.subTest(value=value):
                response = self.patch(ada, {"email": value})
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data["error"], message)

    def test_conflicting_addresses_are_refused(self):
        ada = self.add_person("Ada", "ada@example.com")
        bob = self.add_person("Bob", "bob@example.com")
        inactive = create_member("gone@example.com", "Gone", "Away", is_active=False)
        self.assertFalse(inactive.is_active)

        taken = self.patch(bob, {"email": "ada@example.com"})
        own = self.patch(bob, {"email": ORGANIZER_EMAIL})
        gone = self.patch(bob, {"email": "gone@example.com"})

        self.assertEqual(taken.status_code, 409)
        self.assertEqual(taken.data["error"], "ada@example.com is already a participant.")
        self.assertEqual(own.status_code, 409)
        self.assertEqual(own.data["error"], OWN_ADDRESS_MESSAGE)
        self.assertEqual(gone.status_code, 409)
        self.assertEqual(gone.data["error"], "This email belongs to an inactive account.")
        bob.refresh_from_db()
        self.assertEqual(
            EventInvitation.objects.get(event=self.event, member=bob.member).email,
            "bob@example.com",
        )
        self.assertTrue(Participant.objects.filter(pk=ada.pk).exists())

    @override_settings(INVITATION_MAX_EVENT_RECIPIENTS=1)
    def test_the_invitation_limit_still_applies(self):
        ada = self.add_person("Ada", "ada@example.com")
        EventInvitation.objects.create(event=self.event, email="someone@example.com")

        response = self.patch(ada, {"email": "ada.new@example.com"})

        self.assertEqual(response.status_code, 409)
        self.assertIn("at most 1 invitation recipients", response.data["error"])

    def test_people_who_already_acted_keep_their_address(self):
        claimed = self.add_person("Claimed", "claimed@example.com")
        Participant.objects.filter(pk=claimed.pk).update(response_claimed_at=timezone.now())
        accepted = self.add_person("Accepted", "accepted@example.com")
        EventInvitation.objects.filter(member=accepted.member).update(accepted_at=timezone.now())
        signed_in = self.add_person("Signed", "signed@example.com")
        self.session_for(signed_in)

        for participant in (claimed, accepted, signed_in):
            with self.subTest(name=participant.participant_name):
                self.assertFalse(self.row(participant)["canOrganizerEditEmail"])
                response = self.patch(participant, {"email": "new@example.com"})
                self.assertEqual(response.status_code, 409)
                self.assertEqual(response.data["error"], EMAIL_LOCKED_MESSAGE)

    def test_an_email_being_sent_blocks_the_change(self):
        ada = self.add_person("Ada", "ada@exmaple.com", send=True)
        self.invitation_jobs(ada).update(status=EmailDeliveryJob.Status.PROCESSING)

        response = self.patch(ada, {"email": "ada@example.com"})

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["error"], EMAIL_SENDING_MESSAGE)
        self.assertEqual(
            EventInvitation.objects.get(event=self.event, member=ada.member).email,
            "ada@exmaple.com",
        )

    def test_the_organizer_row_keeps_the_account_address(self):
        self.client.post(f"/events/participants?code={self.event.code}", {}, format="json")
        own = Participant.objects.get(event=self.event, member=self.organizer)

        response = self.patch(own, {"email": "other@example.com"})

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["error"], OWN_ROW_EMAIL_MESSAGE)

    def test_email_and_name_change_together(self):
        ada = self.add_person("Ada", "ada@exmaple.com")

        response = self.patch(ada, {"email": "ada@example.com", "name": "Ada Lovelace"})

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["participant"]["name"], "Ada Lovelace")
        self.assertEqual(response.data["participant"]["email"], "ada@example.com")
