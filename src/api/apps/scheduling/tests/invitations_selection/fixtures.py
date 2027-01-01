"""Invitation sends by filter, their preview, and the skip breakdown they report."""

import uuid

from django.utils import timezone

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.mail.services import enqueue_email_job
from apps.scheduling.models import Participant
from apps.scheduling.tests.invitations_roster.delivery import RosterDeliveryCase

ORGANIZER_EMAIL = "preview-owner@example.com"


NO_SKIPS = {"alreadyInvited": 0, "noEmail": 0, "organizer": 0, "inFlight": 0}


class RosterInvitationPreviewCase(RosterDeliveryCase):
    def setUp(self):
        self.create_roster_event(ORGANIZER_EMAIL, "PREVIEW1", "Preview")

    def add_job(self, invitation, status, **fields):
        key = str(uuid.uuid4())
        job, _created = enqueue_email_job(
            idempotency_key=f"preview:{key}",
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient=invitation.email,
            subject="Subject",
            body="Body",
            message_id=f"<preview-{key}@releviz.local>",
            event=self.event,
            invitation=invitation,
        )
        EmailDeliveryJob.objects.filter(pk=job.pk).update(status=status, **fields)
        return job

    def self_joined(self, index, *, primary_contact=True):
        """Someone who joined with the event code: an account, no invitation.

        Without ``primary_contact`` the account has no address on file at all.
        """

        member = create_member(f"joined-{index}@example.com", "Joined", str(index))
        if not primary_contact:
            ContactEmail.objects.filter(member=member).delete()
        return Participant.objects.create(
            event=self.event,
            member=member,
            participant_name=f"Joined {index}",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )

    def roster(self):
        response = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def mixed_roster(self):
        """One person of each kind a send tells apart; returns them by name."""

        people = {
            "Ada": self.add_person("Ada", "ada@example.com"),
            "Grace": self.add_person("Grace", "grace@example.com"),
            "Hal": self.add_person("Hal", "hal@example.com"),
            "Kim": self.add_person("Kim", managed=True),
        }
        grace_invitation = self.invitation_for(people["Grace"])
        grace_invitation.first_sent_at = timezone.now()
        grace_invitation.save(update_fields=["first_sent_at", "updated_at"])
        self.add_job(self.invitation_for(people["Hal"]), EmailDeliveryJob.Status.PENDING)
        lee_member = create_member("lee@example.com", "Lee", "Person")
        ContactEmail.objects.filter(member=lee_member).delete()
        people["Lee"] = Participant.objects.create(
            event=self.event,
            member=lee_member,
            participant_name="Lee",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        joined = self.client.post(f"/events/participants?code={self.event.code}", {}, format="json")
        self.assertEqual(joined.status_code, 201, joined.data)
        people["Olive"] = Participant.objects.get(event=self.event, member=self.organizer)
        return people
