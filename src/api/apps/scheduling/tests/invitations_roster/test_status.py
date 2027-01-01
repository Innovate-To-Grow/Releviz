import uuid

from rest_framework.test import APIClient

from apps.authn.tests.support.members import token_for
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import EventInvitation
from apps.scheduling.services.invitations import mark_invitation_for_member
from apps.scheduling.tests.invitations_roster.fixtures import RosterInvitationApiCase


class StatusTests(RosterInvitationApiCase):
    def test_invitation_status_follows_dispatch_and_participant_responses(self):
        ada = self.add_person("Ada", "ada@example.com")
        grace = self.add_person("Grace", "grace@example.com")
        self.assertEqual(
            self.roster_statuses(),
            {"ada@example.com": "not_sent", "grace@example.com": "not_sent"},
        )
        self.assertEqual(
            self.participant_statuses(),
            {"ada@example.com": "not_sent", "grace@example.com": "not_sent"},
        )

        entered = self.client.put(
            (f"/events/participants/update?code={self.event.code}&participantId={grace.member_id}"),
            {
                "availabilityInperson": [1, 0],
                "submitted": 1,
                "expectedVersion": grace.version,
            },
            format="json",
        )
        self.assertEqual(entered.status_code, 200, entered.data)
        self.assertEqual(entered.data["participant"]["submitted"], 1)
        self.assertEqual(entered.data["participant"]["invitationStatus"], "not_sent")
        grace_invitation = EventInvitation.objects.get(event=self.event, member=grace.member)
        self.assertEqual(grace_invitation.status, EventInvitation.Status.SUBMITTED)
        # A response the organizer enters is not the person accepting the invitation.
        self.assertIsNone(grace_invitation.accepted_at)
        self.assertIsNone(grace_invitation.joined_at)
        self.assertIsNone(grace_invitation.first_sent_at)
        self.assertEqual(self.roster_statuses()["grace@example.com"], "not_sent")
        self.assertEqual(self.participant_statuses()["grace@example.com"], "not_sent")
        self.assertEqual(
            self.roster_statuses("&invitationStatus=not_sent&submitted=true"),
            {"grace@example.com": "not_sent"},
        )

        queued = self.send([ada.pk])
        self.assertEqual(queued.status_code, 202, queued.data)
        self.assertEqual(queued.data["queuedCount"], 1)
        self.assertEqual(self.roster_statuses()["ada@example.com"], "not_sent")
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 1)
        self.assertEqual(self.roster_statuses()["ada@example.com"], "sent")
        self.assertEqual(self.participant_statuses()["ada@example.com"], "sent")
        readded = self.client.post(
            f"/events/participants/managed?code={self.event.code}",
            {
                "name": "Ada",
                "email": "ada@example.com",
                "idempotencyKey": str(uuid.uuid4()),
                "sendInvitation": False,
            },
            format="json",
        )
        self.assertEqual(readded.status_code, 200, readded.data)
        self.assertFalse(readded.data["created"])
        self.assertEqual(readded.data["participant"]["invitationStatus"], "sent")
        self.assertEqual(
            self.roster_statuses("&invitationStatus=sent"), {"ada@example.com": "sent"}
        )

        mark_invitation_for_member(event=self.event, member=ada.member)
        self.assertEqual(self.roster_statuses()["ada@example.com"], "accepted")
        self.assertEqual(self.participant_statuses()["ada@example.com"], "accepted")
        self.assertEqual(
            self.roster_statuses("&invitationStatus=accepted"),
            {"ada@example.com": "accepted"},
        )
        self.assertEqual(self.roster_statuses("&invitationStatus=sent"), {})

        resend_grace = self.send([grace.pk])
        self.assertEqual(resend_grace.data["queuedCount"], 1)
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 1)
        self.assertEqual(self.roster_statuses()["grace@example.com"], "sent")
        self.assertEqual(self.participant_statuses()["grace@example.com"], "sent")

        grace.refresh_from_db()
        grace_client = APIClient()
        grace_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(grace.member)}")
        own = grace_client.put(
            (f"/events/participants/update?code={self.event.code}&participantId={grace.member_id}"),
            {
                "availabilityInperson": [1, 1],
                "submitted": 1,
                "expectedVersion": grace.version,
            },
            format="json",
        )
        self.assertEqual(own.status_code, 200, own.data)
        self.assertEqual(self.roster_statuses()["grace@example.com"], "accepted")
        self.assertEqual(self.participant_statuses()["grace@example.com"], "accepted")
