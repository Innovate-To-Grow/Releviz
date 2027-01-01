from django.test import override_settings

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant
from apps.scheduling.services.invitations import (
    ManagedParticipantError,
    create_or_reuse_managed_participant,
)
from apps.scheduling.services.slots.availability import default_availability
from apps.scheduling.tests.temporary_access_accounts.fixtures import TemporaryAccountCoverageCase


class CreationTests(TemporaryAccountCoverageCase):
    def test_managed_participant_rejects_permission_lock_and_invalid_identity_inputs(self):
        cases = [
            (
                "non-organizer",
                self.event,
                self.outsider,
                "Managed Person",
                "managed@example.com",
                403,
                "Only the organizer can create managed participants.",
            ),
            (
                "closed event",
                self.create_event("COVER002", status=Event.Status.CLOSED),
                self.organizer,
                "Managed Person",
                "managed@example.com",
                409,
                "Responses cannot change while the event is closed.",
            ),
            (
                "missing name",
                self.event,
                self.organizer,
                "   ",
                "managed@example.com",
                400,
                "Name is required.",
            ),
            (
                "long name",
                self.event,
                self.organizer,
                "x" * 101,
                "managed@example.com",
                400,
                "Name is too long (max 100).",
            ),
            (
                "long email",
                self.event,
                self.organizer,
                "Managed Person",
                f"{'x' * 250}@x.com",
                400,
                "Email is too long (max 254).",
            ),
            (
                "invalid email",
                self.event,
                self.organizer,
                "Managed Person",
                "not-an-email",
                400,
                "Enter a valid email address.",
            ),
        ]

        for label, event, organizer, name, email, status_code, message in cases:
            with self.subTest(label=label):
                with self.assertRaises(ManagedParticipantError) as caught:
                    create_or_reuse_managed_participant(
                        event=event,
                        organizer=organizer,
                        name=name,
                        email=email,
                    )
                self.assertEqual(caught.exception.status_code, status_code)
                self.assertEqual(str(caught.exception), message)

    @override_settings(EVENT_MAX_PARTICIPANTS=1)
    def test_managed_participant_enforces_the_event_participant_limit(self):
        existing = create_member("managed-cap-existing@example.com")
        Participant.objects.create(
            event=self.event,
            member=existing,
            participant_name="Existing",
            availability_inperson=default_availability(self.event),
            availability_virtual=default_availability(self.event),
        )

        with self.assertRaisesMessage(ManagedParticipantError, "at most 1 participants") as caught:
            create_or_reuse_managed_participant(
                event=self.event,
                organizer=self.organizer,
                name="Over capacity",
                email="managed-over-capacity@example.com",
            )
        self.assertEqual(caught.exception.status_code, 409)
        self.assertFalse(
            ContactEmail.objects.filter(email_address="managed-over-capacity@example.com").exists()
        )
