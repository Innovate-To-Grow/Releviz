import uuid
from datetime import timedelta

from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.services.invitations import EventEmailRequestError, send_roster_invitations
from apps.scheduling.tests.invitations_selection.fixtures import (
    NO_SKIPS,
    RosterInvitationPreviewCase,
)


class InFlightTests(RosterInvitationPreviewCase):
    def test_in_flight_skip_follows_the_newest_invitation_email(self):
        """The send skips as in flight exactly the rows the roster shows as sending.

        An earlier invitation email can still be backing off after a transient
        error when a later one for the same invitation has failed for good; the
        roster reduces that to the newest email, so the send must too, or the
        organizer could not retry the failure the list reports.
        """

        ada = self.add_person("Ada", "ada@example.com")
        invitation = self.invitation_for(ada)
        now = timezone.now()
        self.add_job(
            invitation,
            EmailDeliveryJob.Status.RETRY,
            created_at=now - timedelta(minutes=5),
            next_attempt_at=now + timedelta(hours=1),
        )
        self.add_job(invitation, EmailDeliveryJob.Status.PERMANENT_FAILURE, created_at=now)

        listing = self.roster()
        self.assertEqual(listing["participants"][0]["invitationDelivery"], "failed")
        self.assertEqual(listing["overall"]["failed"], 1)
        self.assertEqual(listing["overall"]["sending"], 0)
        self.assertEqual(listing["overall"]["notInvited"], 1)

        preview = self.post({"filter": {"invitationStatus": "failed"}, "preview": True})
        self.assertEqual(preview.status_code, 200, preview.data)
        email = preview.data.pop("email")
        self.assertEqual(
            preview.data,
            {
                "preview": True,
                "requestedCount": 1,
                "willSend": 1,
                "skipped": NO_SKIPS,
                "sample": {"name": "Ada", "email": "ada@example.com"},
            },
        )
        self.assertIn("invitation=preview", email["text"])

        sent = self.post(
            {"filter": {"invitationStatus": "failed"}, "idempotencyKey": str(uuid.uuid4())}
        )
        self.assertEqual(sent.status_code, 202, sent.data)
        self.assertEqual(sent.data["queuedCount"], 1)
        self.assertEqual(sent.data["skipped"], NO_SKIPS)
        self.assertEqual(
            EmailDeliveryJob.objects.filter(
                invitation=invitation, status=EmailDeliveryJob.Status.PENDING
            ).count(),
            1,
        )

        # Now the newest email is the one waiting to go out, and the row and
        # the send agree on that too.
        self.assertEqual(self.roster()["participants"][0]["invitationDelivery"], "queued")
        again = self.post({"participantIds": [str(ada.pk)], "preview": True, "resend": True})
        self.assertEqual(again.status_code, 200, again.data)
        self.assertEqual(again.data["willSend"], 0)
        self.assertEqual(again.data["skipped"], {**NO_SKIPS, "inFlight": 1})

    def test_service_requires_exactly_one_selector(self):
        ada = self.add_person("Ada", "ada@example.com")
        for selection in [{}, {"participant_ids": [ada.pk], "roster_filter": {"all": True}}]:
            with (
                self.subTest(selection=selection),
                self.assertRaisesMessage(
                    EventEmailRequestError, "Provide participantIds or filter."
                ),
            ):
                send_roster_invitations(
                    event=self.event,
                    organizer=self.organizer,
                    resend=False,
                    idempotency_key=uuid.uuid4(),
                    **selection,
                )
        self.assertFalse(EmailDeliveryRequest.objects.exists())
