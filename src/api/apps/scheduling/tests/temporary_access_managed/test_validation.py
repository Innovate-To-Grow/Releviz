from django.contrib.auth import get_user_model

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.temporary_access_managed.fixtures import (
    NOT_OWNED_MESSAGE,
    OWN_EMAIL_MESSAGE,
    OrganizerManagedParticipantCase,
)


class ValidationTests(OrganizerManagedParticipantCase):
    def test_managed_person_requests_are_validated(self):
        ContactEmail.objects.create(
            member=self.organizer,
            email_address="alias@example.com",
            email_type="secondary",
            verified=False,
        )
        pending = create_member("pending@example.com", "Pending", "Account", contact_verified=False)
        member_count = get_user_model().objects.count()

        cases = [
            (
                "not owned",
                {"name": "Cousin", "email": "cousin@example.com", "organizerManaged": True},
                400,
                NOT_OWNED_MESSAGE,
                None,
            ),
            (
                "unverified own address",
                {"name": "Cousin", "email": "alias@example.com", "organizerManaged": True},
                400,
                NOT_OWNED_MESSAGE,
                None,
            ),
            (
                "non-boolean flag",
                {"name": "Cousin", "organizerManaged": "yes"},
                400,
                "organizerManaged must be true or false",
                None,
            ),
            (
                "invalid phone",
                {"name": "Cousin", "organizerManaged": True, "phone": "call me"},
                400,
                "Enter a valid phone number.",
                None,
            ),
            (
                "long phone",
                {"name": "Cousin", "organizerManaged": True, "phone": "1" * 33},
                400,
                "Phone is too long (max 32).",
                None,
            ),
            (
                "own verified address without the flag",
                {"name": "Cousin", "organizerManaged": False},
                409,
                OWN_EMAIL_MESSAGE,
                "organizer_own_email",
            ),
            (
                "own unverified address without the flag",
                {"name": "Cousin", "email": "alias@example.com"},
                409,
                OWN_EMAIL_MESSAGE,
                "organizer_own_email",
            ),
            (
                "unverified full account without the flag",
                {"name": "Cousin", "email": "pending@example.com", "organizerManaged": False},
                409,
                "This email belongs to an unverified full account.",
                None,
            ),
        ]
        for label, fields, status_code, message, error_code in cases:
            with self.subTest(label=label):
                response = self.add_person(fields.pop("name"), **fields)
                self.assertEqual(response.status_code, status_code, response.data)
                self.assertEqual(response.data["error"], message)
                if error_code:
                    self.assertEqual(response.data["errorCode"], error_code)
                else:
                    self.assertNotIn("errorCode", response.data)

        self.assertFalse(Participant.objects.filter(event=self.event).exists())
        self.assertFalse(EventInvitation.objects.filter(event=self.event).exists())
        self.assertEqual(get_user_model().objects.count(), member_count)
        self.assertTrue(get_user_model().objects.filter(pk=pending.pk).exists())

    def test_requests_without_the_new_keys_are_unchanged(self):
        created = self.add_person("Managed Person", email="managed@example.com")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["autoInvitedCount"], 1)
        self.assertFalse(created.data["participant"]["organizerManaged"])
        self.assertEqual(created.data["participant"]["phone"], "")
        self.assertEqual(created.data["participant"]["email"], "managed@example.com")
        self.assertEqual(created.data["participant"]["accountAccess"], "temporary")
        participant = Participant.objects.get(member_id=created.data["participant"]["id"])
        self.assertFalse(participant.organizer_managed)
        self.assertEqual(participant.contact_email, "")
        self.assertEqual(participant.contact_phone, "")
        self.assertEqual(participant.member.email, "managed@example.com")
        self.assertTrue(ContactEmail.objects.filter(member=participant.member).exists())
        self.assertEqual(EventInvitation.objects.filter(event=self.event).count(), 1)
        self.assertEqual(EmailDeliveryJob.objects.filter(event=self.event).count(), 1)

        explicit = self.add_person(
            "Phoned Person",
            email="phoned@example.com",
            phone=" 555 123 4567 ",
            organizerManaged=None,
        )
        self.assertEqual(explicit.status_code, 201, explicit.data)
        self.assertEqual(explicit.data["participant"]["phone"], "555 123 4567")
        self.assertFalse(explicit.data["participant"]["organizerManaged"])
        phoned = Participant.objects.get(member_id=explicit.data["participant"]["id"])
        self.assertEqual(phoned.contact_phone, "555 123 4567")
        self.assertFalse(phoned.organizer_managed)
        self.assertEqual(EventInvitation.objects.filter(event=self.event).count(), 2)
        row = next(row for row in self.roster_rows() if row["name"] == "Phoned Person")
        self.assertEqual(row["phone"], "555 123 4567")
        self.assertEqual(row["email"], "phoned@example.com")
        self.assertFalse(row["organizerManaged"])
