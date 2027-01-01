from rest_framework.test import APIClient

from apps.scheduling.models import EventInvitation, TemporaryEventSession
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class ScheduleTests(TemporaryAccessEdgeFixture):
    def test_participant_endpoint_records_submit_withdraw_and_first_draft_transitions(self):
        endpoint = f"/events/temp-access/participant?code={self.event.code}"
        origin = {"HTTP_ORIGIN": "http://testserver"}
        client = self.temp_client()

        submitted = client.put(
            endpoint,
            {"submitted": 1, "expectedVersion": 1},
            format="json",
            **origin,
        )
        self.assertEqual(submitted.status_code, 200)
        self.participant.refresh_from_db()
        self.assertIsNotNone(self.participant.first_submitted_at)
        self.assertIsNotNone(self.participant.last_submitted_at)
        self.invitation.refresh_from_db()
        self.assertEqual(self.invitation.status, EventInvitation.Status.SUBMITTED)

        resubmitted = client.put(
            endpoint,
            {
                "availabilityInperson": [0.5, 0],
                "expectedVersion": self.participant.version,
            },
            format="json",
            **origin,
        )
        self.assertEqual(resubmitted.status_code, 200)
        self.participant.refresh_from_db()

        withdrawn = client.put(
            endpoint,
            {"submitted": 0, "expectedVersion": self.participant.version},
            format="json",
            **origin,
        )
        self.assertEqual(withdrawn.status_code, 200)
        self.participant.refresh_from_db()
        self.assertIsNotNone(self.participant.first_draft_saved_at)
        self.invitation.refresh_from_db()
        self.assertEqual(self.invitation.status, EventInvitation.Status.DRAFT_SAVED)

        self.participant.first_draft_saved_at = None
        self.participant.save(update_fields=["first_draft_saved_at", "updated_at"])
        drafted = client.put(
            endpoint,
            {
                "availabilityInperson": [1, 0],
                "expectedVersion": self.participant.version,
            },
            format="json",
            **origin,
        )
        self.assertEqual(drafted.status_code, 200)
        self.participant.refresh_from_db()
        self.assertIsNotNone(self.participant.first_draft_saved_at)

        repeated_draft = client.put(
            endpoint,
            {
                "availabilityVirtual": [1, 0],
                "expectedVersion": self.participant.version,
            },
            format="json",
            **origin,
        )
        self.assertEqual(repeated_draft.status_code, 200)

    def test_logout_without_an_active_session_remains_idempotent(self):
        response = APIClient().post(
            "/events/temp-access/logout",
            {},
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(response.status_code, 204)
        self.assertEqual(TemporaryEventSession.objects.filter(revoked_at__isnull=True).count(), 1)
