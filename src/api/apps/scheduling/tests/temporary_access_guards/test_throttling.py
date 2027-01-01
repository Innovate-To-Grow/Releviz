from types import SimpleNamespace

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant
from apps.scheduling.tests.temporary_access_guards.fixtures import TemporaryAccessEdgeFixture
from apps.scheduling.views import EventInvitationsView, EventRemindersView, ManagedParticipantView


class ThrottlingTests(TemporaryAccessEdgeFixture):
    def test_request_throttle_identities_and_managed_idempotency_validation(self):
        request = SimpleNamespace(user=self.organizer)
        expected_identity = str(self.organizer.pk)
        self.assertEqual(
            ManagedParticipantView().get_auth_rate_identity(request),
            expected_identity,
        )
        self.assertEqual(
            EventInvitationsView().get_auth_rate_identity(request),
            expected_identity,
        )
        self.assertEqual(
            EventRemindersView().get_auth_rate_identity(request),
            expected_identity,
        )

        invalid_key = self.organizer_client().post(
            f"/events/participants/managed?code={self.event.code}",
            {
                "name": "Invalid key",
                "email": "invalid-key@example.com",
                "idempotencyKey": "not-a-uuid",
            },
            format="json",
        )
        self.assertEqual(invalid_key.status_code, 400)
        self.assertEqual(invalid_key.data["error"], "idempotencyKey must be a UUID")

    def test_organizer_roster_metadata_is_locked_with_the_event(self):
        self.event.status = Event.Status.ARCHIVED
        self.event.save(update_fields=["status", "updated_at"])

        response = self.organizer_client().put(
            (
                f"/events/participants/update?code={self.event.code}"
                f"&participantId={self.temporary.pk}"
            ),
            {"groupName": "Locked"},
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["errorCode"], "participant_roster_locked")

    def test_organizer_participant_listing_uses_invitation_private_metadata(self):
        full = create_member("edge-full@example.com", "Full", "Person")
        full_participant = Participant.objects.create(
            event=self.event,
            member=full,
            participant_name="Full Person",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        response = self.organizer_client().get(f"/events/participants?code={self.event.code}")
        self.assertEqual(response.status_code, 200)
        by_id = {item["id"]: item for item in response.data["participants"]}
        self.assertEqual(by_id[str(self.participant.pk)]["invitationStatus"], "sent")
        self.assertEqual(by_id[str(self.participant.pk)]["email"], "edge-temp@example.com")
        self.assertEqual(by_id[str(full_participant.pk)]["accountAccess"], "full")
        self.assertFalse(response.data["scheduleDataIncluded"])
