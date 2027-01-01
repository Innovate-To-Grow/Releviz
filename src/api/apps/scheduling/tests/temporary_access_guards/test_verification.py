from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Participant
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture


class VerificationTests(TemporaryAccessEdgeFixture):
    def test_regular_participant_rename_permissions_and_temporary_name_validation(self):
        full = create_member("rename-full@example.com", "Full", "Person")
        full_participant = Participant.objects.create(
            event=self.event,
            member=full,
            participant_name="Full Person",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        self_client = APIClient()
        self_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(full)}")
        self_denied = self_client.put(
            f"/events/participants/update?code={self.event.code}&participantId={full.pk}",
            {"name": "Renamed", "expectedVersion": full_participant.version},
            format="json",
        )
        self.assertEqual(self_denied.status_code, 403)

        organizer = self.organizer_client()
        organizer_denied = organizer.put(
            f"/events/participants/update?code={self.event.code}&participantId={full.pk}",
            {"name": "Renamed", "expectedVersion": full_participant.version},
            format="json",
        )
        self.assertEqual(organizer_denied.status_code, 403)
        self.assertEqual(
            organizer_denied.data["errorCode"],
            "organizer_edit_participant_owned",
        )
        self.assertEqual(organizer_denied.data["participant"]["accountAccess"], "full")
        # No organizer invitation links this row, so the person joined on their own:
        # the write-time guard claims it.
        full_participant.refresh_from_db()
        self.assertIsNotNone(full_participant.response_claimed_at)

        endpoint = (
            f"/events/participants/update?code={self.event.code}&participantId={self.temporary.pk}"
        )
        empty = organizer.put(
            endpoint,
            {"name": "  ", "expectedVersion": self.participant.version},
            format="json",
        )
        self.assertEqual(empty.status_code, 400)
        too_long = organizer.put(
            endpoint,
            {"name": "x" * 101, "expectedVersion": self.participant.version},
            format="json",
        )
        self.assertEqual(too_long.status_code, 400)

    def test_session_endpoint_requires_event_scope_and_hides_results_without_permission(self):
        client = self.temp_client()
        missing = client.get("/events/temp-access/session")
        self.assertEqual(missing.status_code, 400)
        response = client.get(f"/events/temp-access/session?code={self.event.code}")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["canViewResults"])
        self.assertNotIn("results", response.data)
