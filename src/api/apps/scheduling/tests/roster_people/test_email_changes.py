from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import Event, EventInvitation, Participant, UserEvent, Weight
from apps.scheduling.services.roster_groups import ensure_groups
from apps.scheduling.tests.roster_people.fixtures import RosterPeopleTestCase


class EmailChangesTests(RosterPeopleTestCase):
    def test_a_mistyped_address_moves_the_row_to_a_new_identity(self):
        ada = self.add_person("Ada", "ada@exmaple.com", send=True)
        group = ensure_groups(event=self.event, names=["Team 1"])[0]
        ada.groups.add(group)
        Weight.objects.create(event=self.event, participant=ada, weight=0.25)
        Participant.objects.filter(pk=ada.pk).update(availability_inperson=[1, 1])
        old_member_id = ada.member_id
        old_invitation = EventInvitation.objects.get(event=self.event, member_id=old_member_id)
        old_job = EmailDeliveryJob.objects.get(invitation=old_invitation)
        revision = Event.objects.get(pk=self.event.pk).results_revision
        self.assertTrue(self.row(ada)["canOrganizerEditEmail"])
        version = Participant.objects.get(pk=ada.pk).version

        response = self.patch(ada, {"email": " Ada@Example.com "})

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["resultsRevision"], revision + 1)
        row = response.data["participant"]
        self.assertEqual(row["email"], "ada@example.com")
        self.assertEqual(row["name"], "Ada")
        self.assertEqual(row["invitationStatus"], "not_sent")
        self.assertEqual(row["groups"], [{"id": group.pk, "name": "Team 1"}])
        self.assertEqual(row["weight"], 0.25)
        self.assertEqual(row["accountAccess"], "temporary")
        self.assertTrue(row["canOrganizerEditEmail"])
        self.assertEqual(row["version"], version + 1)
        ada.refresh_from_db()
        self.assertNotEqual(ada.member_id, old_member_id)
        self.assertEqual(ada.availability_inperson, [1, 1])
        self.assertEqual(ada.member.email, "ada@example.com")
        self.assertFalse(EventInvitation.objects.filter(pk=old_invitation.pk).exists())
        new_invitation = EventInvitation.objects.get(event=self.event, member=ada.member)
        self.assertEqual(new_invitation.email, "ada@example.com")
        self.assertIsNone(new_invitation.first_sent_at)
        self.assertEqual(new_invitation.invited_by, self.organizer)
        old_job.refresh_from_db()
        self.assertEqual(old_job.status, EmailDeliveryJob.Status.CANCELED)
        self.assertFalse(
            UserEvent.objects.filter(event=self.event, member_id=old_member_id).exists()
        )
        self.assertTrue(
            UserEvent.objects.filter(
                event=self.event, member=ada.member, role="participant"
            ).exists()
        )

    def test_the_same_address_changes_nothing(self):
        ada = self.add_person("Ada", "ada@example.com")
        version = Participant.objects.get(pk=ada.pk).version
        revision = Event.objects.get(pk=self.event.pk).results_revision

        response = self.patch(ada, {"email": "ADA@example.com"})

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["participant"]["version"], version)
        self.assertEqual(response.data["resultsRevision"], revision)

    def test_an_existing_account_takes_over_the_row_until_they_answer(self):
        ada = self.add_person("Ada", "ada.old@example.com")
        account = create_member("ada@example.com", "Ada", "Lovelace")

        response = self.patch(ada, {"email": "ada@example.com"})

        self.assertEqual(response.status_code, 200, response.data)
        row = response.data["participant"]
        self.assertEqual(row["memberId"], str(account.pk))
        self.assertEqual(row["accountAccess"], "full")
        self.assertTrue(row["canOrganizerEditAvailability"])

    def test_another_address_of_the_same_account_keeps_the_member(self):
        account = create_member("ada@example.com", "Ada", "Lovelace")
        ContactEmail.objects.create(
            member=account,
            email_address="ada@work.example.com",
            email_type="secondary",
            verified=True,
        )
        ada = self.add_person("Ada", "ada@example.com")

        response = self.patch(ada, {"email": "ada@work.example.com"})

        self.assertEqual(response.status_code, 200, response.data)
        ada.refresh_from_db()
        self.assertEqual(ada.member_id, account.pk)
        self.assertEqual(
            list(EventInvitation.objects.filter(event=self.event).values_list("email", flat=True)),
            ["ada@work.example.com"],
        )
        self.assertEqual(
            UserEvent.objects.filter(event=self.event, member=account, role="participant").count(),
            1,
        )

    def test_a_person_with_no_email_becomes_invitable(self):
        managed = self.add_person("Grandma", managed=True)
        old_member_id = managed.member_id
        self.assertTrue(self.row(managed)["canOrganizerEditEmail"])

        response = self.patch(managed, {"email": "grandma@example.com"})

        self.assertEqual(response.status_code, 200, response.data)
        row = response.data["participant"]
        self.assertFalse(row["organizerManaged"])
        self.assertEqual(row["email"], "grandma@example.com")
        self.assertEqual(row["invitationStatus"], "not_sent")
        managed.refresh_from_db()
        self.assertEqual(managed.contact_email, "")
        self.assertFalse(get_user_model().objects.filter(pk=old_member_id).exists())
        self.assertTrue(
            EventInvitation.objects.filter(
                event=self.event, email="grandma@example.com", member=managed.member
            ).exists()
        )

    def test_a_leftover_invitation_for_the_new_address_is_replaced(self):
        ada = self.add_person("Ada", "ada@exmaple.com")
        stale = EventInvitation.objects.create(
            event=self.event, email="ada@example.com", first_sent_at=timezone.now()
        )

        response = self.patch(ada, {"email": "ada@example.com"})

        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(EventInvitation.objects.filter(pk=stale.pk).exists())
        replacement = EventInvitation.objects.get(event=self.event, email="ada@example.com")
        self.assertIsNone(replacement.first_sent_at)
