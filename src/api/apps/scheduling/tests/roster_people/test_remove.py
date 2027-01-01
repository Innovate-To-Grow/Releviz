from django.contrib.auth import get_user_model

from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import (
    Event,
    EventInvitation,
    Participant,
    ParticipantGroup,
    TemporaryEventSession,
    UserEvent,
    Weight,
)
from apps.scheduling.services.roster.retirement import EMAIL_SENDING_MESSAGE
from apps.scheduling.services.roster_groups import ensure_groups
from apps.scheduling.tests.roster_people.fixtures import RosterPeopleTestCase


class RemoveParticipantTests(RosterPeopleTestCase):
    def test_removing_a_person_deletes_their_row_invitation_and_queued_email(self):
        ada = self.add_person("Ada", "ada@example.com", send=True)
        bob = self.add_person("Bob", "bob@example.com")
        group = ensure_groups(event=self.event, names=["Team 1"])[0]
        ada.groups.add(group)
        Weight.objects.create(event=self.event, participant=ada, weight=0.5)
        invitation = EventInvitation.objects.get(event=self.event, member=ada.member)
        self.session_for(ada)
        job = EmailDeliveryJob.objects.get(invitation=invitation)
        self.assertEqual(job.status, EmailDeliveryJob.Status.PENDING)
        revision = Event.objects.get(pk=self.event.pk).results_revision

        response = self.delete(ada.pk)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data["deleted"])
        self.assertEqual(response.data["resultsRevision"], revision + 1)
        self.assertEqual(
            response.data["groups"],
            [
                {
                    "id": group.pk,
                    "name": "Team 1",
                    "count": 0,
                    "weight": None,
                    "included": None,
                },
                {"id": None, "name": "", "count": 1, "weight": 1.0, "included": True},
            ],
        )
        self.assertFalse(Participant.objects.filter(pk=ada.pk).exists())
        self.assertFalse(EventInvitation.objects.filter(pk=invitation.pk).exists())
        self.assertFalse(Weight.objects.filter(participant_id=ada.pk).exists())
        self.assertFalse(TemporaryEventSession.objects.filter(member=ada.member).exists())
        self.assertFalse(
            UserEvent.objects.filter(
                event=self.event, member=ada.member, role="participant"
            ).exists()
        )
        job.refresh_from_db()
        self.assertEqual(job.status, EmailDeliveryJob.Status.CANCELED)
        self.assertIsNone(job.invitation_id)
        # Their account (a temporary identity with its own address) stays.
        self.assertTrue(get_user_model().objects.filter(pk=ada.member_id).exists())
        # Everyone else is untouched.
        self.assertTrue(Participant.objects.filter(pk=bob.pk).exists())
        self.assertEqual([row["name"] for row in self.roster()["participants"]], ["Bob"])
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

    def test_removing_a_person_with_no_email_deletes_their_backing_member(self):
        managed = self.add_person("Grandma", managed=True)
        member_id = managed.member_id

        response = self.delete(managed.pk)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(get_user_model().objects.filter(pk=member_id).exists())
        self.assertEqual(response.data["groups"], [])

    def test_the_organizer_can_remove_their_own_row(self):
        joined = self.client.post(f"/events/participants?code={self.event.code}", {}, format="json")
        self.assertEqual(joined.status_code, 201, joined.data)
        own = Participant.objects.get(event=self.event, member=self.organizer)

        response = self.delete(own.pk)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(Participant.objects.filter(pk=own.pk).exists())
        self.assertTrue(
            UserEvent.objects.filter(
                event=self.event, member=self.organizer, role="organizer"
            ).exists()
        )
        self.assertFalse(self.roster()["organizerOnRoster"])

    def test_an_email_being_sent_blocks_the_removal(self):
        ada = self.add_person("Ada", "ada@example.com", send=True)
        self.invitation_jobs(ada).update(status=EmailDeliveryJob.Status.PROCESSING)

        response = self.delete(ada.pk)

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["error"], EMAIL_SENDING_MESSAGE)
        self.assertTrue(Participant.objects.filter(pk=ada.pk).exists())
        self.assertTrue(EventInvitation.objects.filter(member=ada.member).exists())

    def test_sent_and_failed_emails_are_left_as_they_were(self):
        ada = self.add_person("Ada", "ada@example.com", send=True)
        self.invitation_jobs(ada).update(status=EmailDeliveryJob.Status.SENT)
        job = self.invitation_jobs(ada).get()

        self.assertEqual(self.delete(ada.pk).status_code, 200)

        job.refresh_from_db()
        self.assertEqual(job.status, EmailDeliveryJob.Status.SENT)

    def test_removal_guards(self):
        ada = self.add_person("Ada", "ada@example.com")
        self.assertEqual(self.delete(ada.pk, code="MISSING1").status_code, 404)
        self.assertEqual(self.delete("999999").status_code, 404)
        self.assertEqual(self.client.delete(f"/events/roster/{ada.pk}").status_code, 400)

        outsider = create_member("outsider@example.com", "Out", "Sider")
        self.authenticate(outsider)
        self.assertEqual(self.delete(ada.pk).status_code, 403)

        self.authenticate(self.organizer)
        Event.objects.filter(pk=self.event.pk).update(status=Event.Status.CLOSED)
        self.assertEqual(self.delete(ada.pk).status_code, 409)
        self.assertTrue(Participant.objects.filter(pk=ada.pk).exists())
