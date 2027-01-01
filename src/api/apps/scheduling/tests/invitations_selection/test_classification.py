import uuid
from unittest.mock import patch

from apps.authn.security import RateLimitDecision, consume_request_rate_limit
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.invitations_selection.fixtures import (
    NO_SKIPS,
    ORGANIZER_EMAIL,
    RosterInvitationPreviewCase,
)


class ClassificationTests(RosterInvitationPreviewCase):
    def test_preview_classifies_the_selection_without_side_effects(self):
        people = self.mixed_roster()
        everyone = [str(person.pk) for person in people.values()]

        with patch(
            "apps.scheduling.endpoints.roster.invitations.consume_request_rate_limit"
        ) as consume:
            preview = self.post({"participantIds": everyone, "preview": True})
        self.assertEqual(preview.status_code, 200, preview.data)
        email = preview.data.pop("email")
        self.assertEqual(
            preview.data,
            {
                "preview": True,
                "requestedCount": 6,
                "willSend": 1,
                "skipped": {"alreadyInvited": 1, "noEmail": 2, "organizer": 1, "inFlight": 1},
                # The one person the send would email, and what they would get.
                "sample": {"name": "Ada", "email": "ada@example.com"},
            },
        )
        self.assertEqual(email["to"], "Ada <ada@example.com>")
        consume.assert_not_called()
        self.assertFalse(EmailDeliveryRequest.objects.filter(event=self.event).exists())
        self.assertEqual(EmailDeliveryJob.objects.count(), 1)
        self.assertFalse(EventInvitation.objects.filter(email=ORGANIZER_EMAIL).exists())

        # Resending reaches the already invited; an email in flight still waits.
        resend = self.post({"participantIds": everyone, "preview": True, "resend": True})
        self.assertEqual(resend.status_code, 200, resend.data)
        self.assertEqual(resend.data["willSend"], 2)
        self.assertEqual(
            resend.data["skipped"],
            {"alreadyInvited": 0, "noEmail": 2, "organizer": 1, "inFlight": 1},
        )

        # A failed delivery never reached Hal, so a plain send tries again.
        EmailDeliveryJob.objects.update(status=EmailDeliveryJob.Status.PERMANENT_FAILURE)
        failed = self.post({"filter": {"invitationStatus": "failed"}, "preview": True})
        self.assertEqual(failed.status_code, 200, failed.data)
        self.assertEqual(failed.data["requestedCount"], 1)
        self.assertEqual(failed.data["willSend"], 1)
        self.assertEqual(failed.data["skipped"], NO_SKIPS)

        invalid = self.post({"participantIds": everyone, "preview": "yes"})
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(invalid.data["error"], "preview must be a boolean.")

    def test_send_reports_the_breakdown_and_charges_only_what_it_queues(self):
        people = self.mixed_roster()
        everyone = [str(person.pk) for person in people.values()]
        key = str(uuid.uuid4())
        expected_skips = {"alreadyInvited": 1, "noEmail": 2, "organizer": 1, "inFlight": 1}

        with patch(
            "apps.scheduling.endpoints.roster.invitations.consume_request_rate_limit",
            wraps=consume_request_rate_limit,
        ) as consume:
            sent = self.post({"participantIds": everyone, "idempotencyKey": key})
        self.assertEqual(sent.status_code, 202, sent.data)
        self.assertEqual(sent.data["requestedCount"], 6)
        self.assertEqual(sent.data["queuedCount"], 1)
        self.assertEqual(sent.data["willSend"], 1)
        self.assertEqual(sent.data["skippedCount"], 5)
        self.assertEqual(sent.data["skipped"], expected_skips)
        self.assertFalse(sent.data["idempotent"])
        consume.assert_called_once()
        self.assertEqual(consume.call_args.kwargs, {"cost": 1})
        self.assertEqual(
            list(
                EmailDeliveryJob.objects.filter(
                    status=EmailDeliveryJob.Status.PENDING, recipient="ada@example.com"
                ).values_list("recipient", flat=True)
            ),
            ["ada@example.com"],
        )

        # The replay tells the same story even once Ada's email has gone out.
        self.assertEqual(dispatch_due_email_jobs(limit=10)["sent"], 2)
        self.assertIsNotNone(self.invitation_for(people["Ada"]).first_sent_at)
        with patch(
            "apps.scheduling.endpoints.roster.invitations.consume_request_rate_limit",
            return_value=RateLimitDecision(allowed=False, retry_after=5),
        ) as consume:
            replay = self.post({"participantIds": everyone, "idempotencyKey": key})
        self.assertEqual(replay.status_code, 202, replay.data)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(replay.data["willSend"], 1)
        self.assertEqual(replay.data["queuedCount"], 1)
        # Hal's email went out too, so he is now among the already invited.
        self.assertEqual(
            replay.data["skipped"],
            {"alreadyInvited": 2, "noEmail": 2, "organizer": 1, "inFlight": 0},
        )
        consume.assert_not_called()

        # A send that queues nobody spends nothing.
        with patch(
            "apps.scheduling.endpoints.roster.invitations.consume_request_rate_limit",
            return_value=RateLimitDecision(allowed=False, retry_after=5),
        ) as consume:
            nothing = self.post({"participantIds": everyone, "idempotencyKey": str(uuid.uuid4())})
        self.assertEqual(nothing.status_code, 202, nothing.data)
        self.assertEqual(nothing.data["queuedCount"], 0)
        self.assertEqual(nothing.data["willSend"], 0)
        self.assertEqual(
            nothing.data["skipped"],
            {"alreadyInvited": 3, "noEmail": 2, "organizer": 1, "inFlight": 0},
        )
        consume.assert_not_called()
