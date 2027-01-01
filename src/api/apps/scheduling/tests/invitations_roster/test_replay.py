import uuid
from unittest.mock import patch

from apps.authn.security import RateLimitDecision, consume_request_rate_limit
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.models import Participant
from apps.scheduling.tests.invitations_roster.fixtures import RosterInvitationApiCase


class ReplayTests(RosterInvitationApiCase):
    def test_replay_fingerprint_mismatch_and_recipient_quota(self):
        ada = self.add_person("Ada", "ada@example.com")
        grace = self.add_person("Grace", "grace@example.com")
        key = uuid.uuid4()

        with patch(
            "apps.scheduling.endpoints.roster.invitations.consume_request_rate_limit",
            wraps=consume_request_rate_limit,
        ) as consume:
            first = self.send([ada.pk, grace.pk], key=key)
        self.assertEqual(first.status_code, 202, first.data)
        self.assertFalse(first.data["idempotent"])
        consume.assert_called_once()
        self.assertEqual(consume.call_args.args[0], "invitation_recipient")
        self.assertEqual(consume.call_args.args[2], str(self.organizer.pk))
        self.assertEqual(consume.call_args.kwargs, {"cost": 2})
        self.assertEqual(EmailDeliveryJob.objects.count(), 2)

        denied = RateLimitDecision(allowed=False, retry_after=9)
        with patch(
            "apps.scheduling.endpoints.roster.invitations.consume_request_rate_limit",
            return_value=denied,
        ) as consume:
            replay = self.send([grace.pk, ada.pk], key=key)
        self.assertEqual(replay.status_code, 202, replay.data)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(replay.data["deliveryRequest"]["id"], first.data["deliveryRequest"]["id"])
        self.assertEqual(replay.data["requestedCount"], 2)
        self.assertEqual(replay.data["queuedCount"], 2)
        self.assertEqual(replay.data["skippedCount"], 0)
        self.assertEqual(replay.data["deliveryRequest"]["delivery"]["pending"], 2)
        consume.assert_not_called()
        self.assertEqual(EmailDeliveryJob.objects.count(), 2)
        self.assertEqual(EmailDeliveryRequest.objects.count(), 1)

        for participant_ids, resend in [
            ([ada.pk], None),
            ([ada.pk, grace.pk], True),
            ([ada.pk, str(grace.member_id)], None),
        ]:
            with self.subTest(participant_ids=participant_ids, resend=resend):
                mismatch = self.send(participant_ids, key=key, resend=resend)
                self.assertEqual(mismatch.status_code, 409, mismatch.data)
                self.assertEqual(
                    mismatch.data["error"],
                    "This idempotency key was already used with different invitation details.",
                )
        self.assertEqual(EmailDeliveryJob.objects.count(), 2)
        self.assertEqual(EmailDeliveryRequest.objects.count(), 1)

        hal = self.add_person("Hal", "hal@example.com")
        with patch(
            "apps.scheduling.endpoints.roster.invitations.consume_request_rate_limit",
            return_value=denied,
        ) as consume:
            throttled = self.send([ada.pk, grace.pk, hal.pk], resend=True)
        self.assertEqual(throttled.status_code, 429)
        self.assertEqual(throttled["Retry-After"], "9")
        consume.assert_called_once()
        # Ada's and Grace's emails are still in flight; only Hal would be queued.
        self.assertEqual(consume.call_args.kwargs, {"cost": 1})
        self.assertEqual(EmailDeliveryRequest.objects.count(), 1)
        self.assertEqual(EmailDeliveryJob.objects.count(), 2)

        Participant.objects.filter(pk=grace.pk).delete()
        shrunk = self.send([ada.pk, grace.pk], key=key)
        self.assertEqual(shrunk.status_code, 202, shrunk.data)
        self.assertTrue(shrunk.data["idempotent"])
        self.assertEqual(shrunk.data["requestedCount"], 1)
        self.assertEqual(shrunk.data["queuedCount"], 2)
        self.assertEqual(shrunk.data["skippedCount"], 0)
