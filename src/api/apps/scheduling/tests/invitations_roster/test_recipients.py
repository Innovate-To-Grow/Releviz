import uuid

from django.core import mail

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.tests.invitations_roster.fixtures import RosterInvitationApiCase


class RecipientsTests(RosterInvitationApiCase):
    def test_other_event_ids_match_nothing_and_hidden_rows_are_still_sent(self):
        hidden = self.add_person("Hidden", "hidden@example.com")
        Participant.objects.filter(pk=hidden.pk).update(hidden=True)
        other_event = Event.objects.create(
            code="OTHERSEL",
            name="Other event",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            days=[2],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        foreign = self.add_person("Foreign", "foreign@example.com", event=other_event)

        response = self.send([hidden.pk, foreign.pk, str(foreign.member_id)])
        self.assertEqual(response.status_code, 202, response.data)
        self.assertEqual(response.data["requestedCount"], 1)
        self.assertEqual(response.data["queuedCount"], 1)
        self.assertEqual(response.data["skippedCount"], 0)
        self.assertEqual(
            list(EmailDeliveryJob.objects.values_list("recipient", flat=True)),
            ["hidden@example.com"],
        )
        self.assertFalse(EmailDeliveryJob.objects.filter(event=other_event).exists())
        self.assertFalse(EmailDeliveryRequest.objects.filter(event=other_event).exists())
        self.assertEqual(self.roster_statuses(), {"hidden@example.com": "not_sent"})
        self.assertEqual(self.participant_statuses(), {})

    def test_resend_keeps_the_custom_message_set_through_the_invitations_endpoint(self):
        ada = self.add_person("Ada", "ada@example.com")
        messaged = self.client.post(
            f"/events/invitations?code={self.event.code}",
            {
                "emails": ["ada@example.com"],
                "message": "Bring your notes.",
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(messaged.status_code, 202, messaged.data)
        invitation = EventInvitation.objects.get(event=self.event, email="ada@example.com")
        self.assertEqual(invitation.custom_message, "Bring your notes.")
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 1)
        self.assertIn("Bring your notes.", mail.outbox[-1].body)
        self.assertEqual(self.roster_statuses(), {"ada@example.com": "sent"})

        resent = self.send([ada.pk], resend=True)
        self.assertEqual(resent.status_code, 202, resent.data)
        self.assertEqual(resent.data["queuedCount"], 1)
        invitation.refresh_from_db()
        self.assertEqual(invitation.custom_message, "Bring your notes.")
        self.assertEqual(invitation.invited_by, self.organizer)
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 1)
        self.assertIn("Bring your notes.", mail.outbox[-1].body)
        self.assertEqual(len(mail.outbox), 2)

    def test_people_without_an_invitation_row_fall_back_to_their_primary_email(self):
        direct_member = create_member("direct@example.com", "Direct", "Person")
        direct = Participant.objects.create(
            event=self.event,
            member=direct_member,
            participant_name="Direct",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        blank_member = create_member("blank@example.com", "Blank", "Person")
        ContactEmail.objects.filter(member=blank_member).delete()
        blank = Participant.objects.create(
            event=self.event,
            member=blank_member,
            participant_name="Blank",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        self.assertFalse(EventInvitation.objects.filter(event=self.event).exists())

        response = self.send([direct.pk, blank.pk])
        self.assertEqual(response.status_code, 202, response.data)
        self.assertEqual(response.data["requestedCount"], 2)
        self.assertEqual(response.data["queuedCount"], 1)
        self.assertEqual(response.data["skippedCount"], 1)
        invitation = EventInvitation.objects.get(event=self.event)
        self.assertEqual(invitation.email, "direct@example.com")
        self.assertEqual(invitation.member, direct_member)
        self.assertEqual(invitation.invited_by, self.organizer)
        self.assertEqual(invitation.custom_message, "")
        self.assertEqual(EmailDeliveryJob.objects.get().recipient, "direct@example.com")

        nothing = self.send([blank.pk])
        self.assertEqual(nothing.status_code, 202, nothing.data)
        self.assertEqual(nothing.data["requestedCount"], 1)
        self.assertEqual(nothing.data["queuedCount"], 0)
        self.assertEqual(nothing.data["skippedCount"], 1)
        self.assertFalse(nothing.data["idempotent"])
        self.assertEqual(nothing.data["deliveryRequest"]["recipientCount"], 0)
        self.assertEqual(nothing.data["deliveryRequest"]["enqueued"], 0)
        self.assertEqual(nothing.data["deliveryRequest"]["delivery"]["total"], 0)
        empty_request = EmailDeliveryRequest.objects.get(pk=nothing.data["deliveryRequest"]["id"])
        self.assertEqual(empty_request.recipient_count, 0)
        self.assertEqual(empty_request.created_job_count, 0)
        self.assertEqual(EmailDeliveryJob.objects.count(), 1)
