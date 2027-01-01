import uuid

from django.contrib.auth import get_user_model
from django.core import mail
from rest_framework.test import APIClient

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import token_for
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import Event, EventInvitation, Participant, ScheduleEditRecord
from apps.scheduling.tests.temporary_access_session.fixtures import TemporaryParticipantAccessCase


class ManagedCreationTests(TemporaryParticipantAccessCase):
    def test_managed_creation_reuses_global_identity_and_queues_one_invitation(self):
        created = self.create_managed()
        self.assertEqual(created.status_code, 201, created.data)
        participant_id = created.data["participant"]["id"]
        self.assertEqual(created.data["participant"]["accountAccess"], "temporary")
        self.assertEqual(created.data["participant"]["email"], "managed@example.com")
        self.assertEqual(created.data["autoInvitedCount"], 1)
        self.assertTrue(created.data["participant"]["canOrganizerEditAvailability"])

        member = get_user_model().objects.get(pk=participant_id)
        self.assertEqual(member.access_level, member.AccessLevel.TEMPORARY)
        self.assertTrue(member.is_active)
        self.assertFalse(member.has_usable_password())
        self.assertFalse(ContactEmail.objects.get(member=member).verified)
        # Organizer-added people start from the event's starting schedule (Available).
        self.assertEqual(created.data["participant"]["availabilityInperson"], [1, 1])
        self.assertEqual(created.data["participant"]["availabilityVirtual"], [1, 1])
        invitation = EventInvitation.objects.get(event=self.event, member=member)
        self.assertIsNone(invitation.first_sent_at)
        self.assertEqual(EmailDeliveryJob.objects.count(), 1)
        self.assertEqual(len(mail.outbox), 0)

        immutable = self.organizer_client.put(
            (f"/events/participants/update?code={self.event.code}&participantId={participant_id}"),
            {"email": "changed@example.com"},
            format="json",
        )
        self.assertEqual(immutable.status_code, 400)
        self.assertFalse(ContactEmail.objects.filter(email_address="changed@example.com").exists())

        duplicate = self.create_managed(
            name="A different submitted name",
            email=" MANAGED@example.com ",
        )
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(duplicate.data["participant"]["id"], participant_id)
        self.assertEqual(duplicate.data["participant"]["name"], "Managed Person")
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)

        other_event = Event.objects.create(
            code="OTHER123",
            name="Other event",
            organizer=self.organizer,
            days=[2],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            starting_availability="busy",
        )
        reused = self.organizer_client.post(
            f"/events/participants/managed?code={other_event.code}",
            {
                "name": "Another display name",
                "email": "managed@example.com",
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(reused.status_code, 201)
        self.assertEqual(reused.data["participant"]["id"], participant_id)
        # A busy-start event seeds the same person with an all-busy schedule instead.
        self.assertEqual(reused.data["participant"]["availabilityInperson"], [0, 0])
        self.assertEqual(reused.data["participant"]["availabilityVirtual"], [0, 0])
        self.assertEqual(
            ContactEmail.objects.filter(email_address="managed@example.com").count(),
            1,
        )

        full = self.create_managed(name="Organizer label", email="full@example.com")
        self.assertEqual(full.status_code, 201)
        self.assertEqual(full.data["participant"]["id"], str(self.full_member.pk))
        self.assertEqual(full.data["participant"]["accountAccess"], "full")
        # The existing account has not answered yet, so the organizer may enter it.
        self.assertTrue(full.data["participant"]["canOrganizerEditAvailability"])
        update_url = (
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.full_member.pk}"
        )
        entered = self.organizer_client.put(
            update_url,
            {
                "availabilityInperson": [0, 1],
                "submitted": 0,
                "expectedVersion": full.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(entered.status_code, 200, entered.data)
        full_participant = Participant.objects.get(event=self.event, member=self.full_member)
        self.assertIsNone(full_participant.response_claimed_at)
        self.assertEqual(
            full_participant.schedule_edit_records.get().source,
            ScheduleEditRecord.Source.ORGANIZER,
        )

        full_client = APIClient()
        full_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(self.full_member)}")
        own = full_client.put(
            update_url,
            {
                "availabilityInperson": [1, 0],
                "submitted": 0,
                "expectedVersion": entered.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(own.status_code, 200, own.data)
        full_participant.refresh_from_db()
        self.assertIsNotNone(full_participant.response_claimed_at)

        denied = self.organizer_client.put(
            update_url,
            {
                "availabilityInperson": [1, 1],
                "submitted": 0,
                "expectedVersion": own.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied.data["errorCode"], "organizer_edit_participant_owned")
        self.assertEqual(denied.data["participant"]["accountAccess"], "full")
        self.assertIs(denied.data["participant"]["canOrganizerEditAvailability"], False)
