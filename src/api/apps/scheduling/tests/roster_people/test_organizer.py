import uuid

from django.contrib.auth import get_user_model

from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.roster_people.fixtures import ORGANIZER_EMAIL, RosterPeopleTestCase


class OrganizerOwnRowTests(RosterPeopleTestCase):
    def test_the_organizer_joins_their_own_roster_and_is_never_invited(self):
        self.assertFalse(self.roster()["organizerOnRoster"])
        ada = self.add_person("Ada", "ada@example.com")

        joined = self.client.post(f"/events/participants?code={self.event.code}", {}, format="json")

        self.assertEqual(joined.status_code, 201, joined.data)
        roster = self.roster()
        self.assertTrue(roster["organizerOnRoster"])
        own = next(item for item in roster["participants"] if item["isOrganizer"])
        self.assertEqual(own["name"], "Olive Organizer")
        self.assertEqual(own["email"], ORGANIZER_EMAIL)
        self.assertFalse(own["canOrganizerEditAvailability"])
        self.assertFalse(own["canOrganizerEditEmail"])
        self.assertFalse(self.row(ada)["isOrganizer"])

        sent = self.client.post(
            f"/events/roster/invitations?code={self.event.code}",
            {
                "participantIds": [own["id"], str(ada.pk)],
                "resend": True,
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )

        self.assertEqual(sent.status_code, 202, sent.data)
        self.assertEqual(sent.data["queuedCount"], 1)
        self.assertEqual(sent.data["skippedCount"], 1)
        self.assertFalse(EventInvitation.objects.filter(email=ORGANIZER_EMAIL).exists())

    def test_an_account_without_a_member_email_shows_its_primary_contact(self):
        # Accounts created with an email code keep the address only as a
        # contact email.
        get_user_model().objects.filter(pk=self.organizer.pk).update(email="")
        self.client.post(f"/events/participants?code={self.event.code}", {}, format="json")

        own = next(item for item in self.roster()["participants"] if item["isOrganizer"])

        self.assertEqual(own["email"], ORGANIZER_EMAIL)
        search = self.client.get(f"/events/roster?code={self.event.code}&search=organizer@")
        self.assertEqual([row["name"] for row in search.data["participants"]], ["Olive Organizer"])

    def test_the_organizer_saves_their_own_schedule(self):
        self.client.post(f"/events/participants?code={self.event.code}", {}, format="json")
        own = Participant.objects.get(event=self.event, member=self.organizer)

        response = self.client.put(
            f"/events/participants/update?code={self.event.code}&participantId={self.organizer.pk}",
            {
                "availabilityInperson": [1, 0],
                "availabilityVirtual": [0, 0],
                "submitted": 1,
                "expectedVersion": own.version,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        own.refresh_from_db()
        self.assertTrue(own.submitted)
        self.assertEqual(own.availability_inperson, [1, 0])
