from unittest.mock import patch

from rest_framework.test import APIClient

from apps.scheduling.models import Event, EventInvitation, Participant, Weight
from apps.scheduling.services.results import build_event_results
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class AccessTests(TemporaryAccessEdgeFixture):
    def test_participant_endpoint_rejects_missing_scope_session_and_identity_changes(self):
        origin = {"HTTP_ORIGIN": "http://testserver"}
        no_code = self.temp_client().put(
            "/events/temp-access/participant",
            {},
            format="json",
            **origin,
        )
        self.assertEqual(no_code.status_code, 400)
        no_session = APIClient().put(
            f"/events/temp-access/participant?code={self.event.code}",
            {},
            format="json",
            **origin,
        )
        self.assertEqual(no_session.status_code, 401)
        self.assertEqual(no_session.data["errorCode"], "temp_session_inactive")

        immutable = self.temp_client().put(
            f"/events/temp-access/participant?code={self.event.code}",
            {"email": "changed@example.com"},
            format="json",
            **origin,
        )
        self.assertEqual(immutable.status_code, 400)

    def test_participant_endpoint_defensively_rejects_an_account_upgraded_after_authentication(
        self,
    ):
        self.temporary.access_level = "full"
        self.temporary.save(update_fields=["access_level"])
        self.session.member = self.temporary
        client = self.temp_client()
        with patch(
            "apps.scheduling.endpoints.temporary_access.participant.temporary_session_from_request",
            return_value=self.session,
        ):
            response = client.put(
                f"/events/temp-access/participant?code={self.event.code}",
                {},
                format="json",
                HTTP_ORIGIN="http://testserver",
            )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["errorCode"], "temp_account_upgraded")
        self.session.refresh_from_db()
        self.assertIsNotNone(self.session.revoked_at)

    def test_participant_endpoint_validates_exclusion_payload_and_version_precondition(self):
        endpoint = f"/events/temp-access/participant?code={self.event.code}"
        origin = {"HTTP_ORIGIN": "http://testserver"}
        client = self.temp_client()

        Participant.objects.filter(pk=self.participant.pk).update(hidden=True)
        removed = client.put(
            endpoint,
            {"availabilityInperson": [1, 0], "expectedVersion": 1},
            format="json",
            **origin,
        )
        self.assertEqual(removed.status_code, 403)
        self.assertEqual(removed.data["errorCode"], "participant_excluded")
        Participant.objects.filter(pk=self.participant.pk).update(hidden=False)

        invalid_availability = client.put(
            endpoint,
            {"availabilityInperson": [2], "expectedVersion": 1},
            format="json",
            **origin,
        )
        self.assertEqual(invalid_availability.status_code, 400)
        invalid_submitted = client.put(
            endpoint,
            {"submitted": 2, "expectedVersion": 1},
            format="json",
            **origin,
        )
        self.assertEqual(invalid_submitted.status_code, 400)
        no_updates = client.put(endpoint, {}, format="json", **origin)
        self.assertEqual(no_updates.status_code, 200)
        missing_version = client.put(
            endpoint,
            {"availabilityInperson": [1, 0]},
            format="json",
            **origin,
        )
        self.assertEqual(missing_version.status_code, 428)
        self.assertEqual(missing_version.data["errorCode"], "participant_version_required")
        boolean_version = client.put(
            endpoint,
            {"availabilityInperson": [1, 0], "expectedVersion": True},
            format="json",
            **origin,
        )
        self.assertEqual(boolean_version.status_code, 428)
        idempotent = client.put(
            endpoint,
            {"availabilityInperson": [0, 0], "expectedVersion": 999},
            format="json",
            **origin,
        )
        self.assertEqual(idempotent.status_code, 200)
        self.participant.refresh_from_db()
        self.assertEqual(self.participant.version, 1)

        conflict = client.put(
            endpoint,
            {"availabilityInperson": [1, 0], "expectedVersion": 999},
            format="json",
            **origin,
        )
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.data["errorCode"], "participant_version_conflict")

        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])
        locked = client.put(
            endpoint,
            {"availabilityInperson": [1, 0], "expectedVersion": 1},
            format="json",
            **origin,
        )
        self.assertEqual(locked.status_code, 409)
        self.assertEqual(locked.data["errorCode"], "event_responses_locked")

    def test_participant_left_out_of_the_results_still_saves_and_submits(self):
        endpoint = f"/events/temp-access/participant?code={self.event.code}"
        origin = {"HTTP_ORIGIN": "http://testserver"}
        client = self.temp_client()
        Weight.objects.create(event=self.event, participant=self.participant, included=False)

        draft = client.put(
            endpoint,
            {"availabilityInperson": [1, 0], "expectedVersion": 1},
            format="json",
            **origin,
        )
        self.assertEqual(draft.status_code, 200, draft.data)
        submitted = client.put(
            endpoint,
            {"submitted": 1, "expectedVersion": draft.data["participant"]["version"]},
            format="json",
            **origin,
        )
        self.assertEqual(submitted.status_code, 200, submitted.data)
        self.participant.refresh_from_db()
        self.assertTrue(self.participant.submitted)
        self.assertEqual(self.participant.availability_inperson, [1, 0])
        self.invitation.refresh_from_db()
        self.assertEqual(self.invitation.status, EventInvitation.Status.SUBMITTED)
        # Still out of the results until the organizer counts them again.
        results = build_event_results(self.event)
        self.assertEqual(results["countedResponseTotal"], 0)
        self.assertEqual(results["exclusionReasons"]["organizerExcluded"], 1)
