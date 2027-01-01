import uuid

from django.contrib.auth import get_user_model
from django.core import mail

from apps.authn.models import ContactEmail
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.temporary_access_session.fixtures import TemporaryParticipantAccessCase


class AddOnlyTests(TemporaryParticipantAccessCase):
    def test_managed_add_only_creates_the_person_without_queueing_an_invitation(self):
        key = uuid.uuid4()
        created = self.create_managed(key=key, send_invitation=False)
        self.assertEqual(created.status_code, 201, created.data)
        participant_id = created.data["participant"]["id"]
        self.assertTrue(created.data["created"])
        self.assertFalse(created.data["restored"])
        self.assertTrue(created.data["memberCreated"])
        self.assertFalse(created.data["idempotent"])
        self.assertIsNone(created.data["deliveryRequest"])
        self.assertEqual(created.data["autoInvitedCount"], 0)
        self.assertEqual(created.data["participant"]["accountAccess"], "temporary")
        self.assertEqual(created.data["participant"]["email"], "managed@example.com")
        self.assertEqual(created.data["participant"]["invitationStatus"], "not_sent")
        self.assertTrue(created.data["participant"]["canOrganizerEditAvailability"])

        member = get_user_model().objects.get(pk=participant_id)
        self.assertEqual(member.access_level, member.AccessLevel.TEMPORARY)
        self.assertFalse(ContactEmail.objects.get(member=member).verified)
        invitation = EventInvitation.objects.get(event=self.event, member=member)
        self.assertIsNone(invitation.first_sent_at)
        self.assertIsNone(invitation.last_sent_at)
        self.assertEqual(invitation.status, EventInvitation.Status.INVITED)
        self.assertFalse(EmailDeliveryJob.objects.exists())
        self.assertFalse(EmailDeliveryRequest.objects.exists())
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 2)

        roster = self.organizer_client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(roster.status_code, 200, roster.data)
        self.assertEqual(roster.data["participants"][0]["memberId"], participant_id)
        self.assertEqual(roster.data["participants"][0]["invitationStatus"], "not_sent")
        self.assertIsNone(roster.data["latestDeliveryRequest"])
        listed = self.organizer_client.get(f"/events/participants?code={self.event.code}")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.data["participants"][0]["invitationStatus"], "not_sent")

        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 0)
        self.assertEqual(len(mail.outbox), 0)

        replay = self.create_managed(key=key, send_invitation=False)
        self.assertEqual(replay.status_code, 200, replay.data)
        self.assertFalse(replay.data["created"])
        self.assertFalse(replay.data["restored"])
        self.assertFalse(replay.data["idempotent"])
        self.assertIsNone(replay.data["deliveryRequest"])
        self.assertEqual(replay.data["autoInvitedCount"], 0)
        self.assertEqual(replay.data["participant"]["id"], participant_id)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)
        self.assertFalse(EmailDeliveryJob.objects.exists())
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 2)

        for value in ["false", 0, 1]:
            with self.subTest(value=value):
                invalid = self.create_managed(email="flag@example.com", send_invitation=value)
                self.assertEqual(invalid.status_code, 400, invalid.data)
                self.assertEqual(invalid.data["error"], "sendInvitation must be a boolean")
        self.assertFalse(Participant.objects.filter(member__email="flag@example.com").exists())

        full = self.create_managed(
            name="Organizer label",
            email="full@example.com",
            send_invitation=False,
        )
        self.assertEqual(full.status_code, 201, full.data)
        self.assertEqual(full.data["participant"]["id"], str(self.full_member.pk))
        self.assertFalse(full.data["memberCreated"])
        self.assertEqual(full.data["participant"]["accountAccess"], "full")
        self.assertTrue(full.data["participant"]["canOrganizerEditAvailability"])
        self.assertEqual(full.data["participant"]["invitationStatus"], "not_sent")
        self.assertIsNone(full.data["deliveryRequest"])
        self.assertEqual(full.data["autoInvitedCount"], 0)
        self.assertIsNone(
            EventInvitation.objects.get(event=self.event, member=self.full_member).first_sent_at
        )
        self.assertFalse(EmailDeliveryJob.objects.exists())
        self.assertFalse(EmailDeliveryRequest.objects.exists())

        sent = self.create_managed(name="Invited Person", email="invited@example.com")
        self.assertEqual(sent.status_code, 201, sent.data)
        self.assertEqual(sent.data["autoInvitedCount"], 1)
        self.assertEqual(sent.data["participant"]["invitationStatus"], "not_sent")
        self.assertEqual(EmailDeliveryJob.objects.count(), 1)
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 1)
        self.assertEqual([message.to for message in mail.outbox], [["invited@example.com"]])
        statuses = {
            item["email"]: item["invitationStatus"]
            for item in self.organizer_client.get(f"/events/roster?code={self.event.code}").data[
                "participants"
            ]
        }
        self.assertEqual(
            statuses,
            {
                "managed@example.com": "not_sent",
                "full@example.com": "not_sent",
                "invited@example.com": "sent",
            },
        )
