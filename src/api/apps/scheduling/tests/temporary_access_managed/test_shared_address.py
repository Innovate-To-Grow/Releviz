import uuid

from django.contrib.auth import get_user_model
from django.core import mail

from apps.authn.models import ContactEmail
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import EventInvitation, Participant, UserEvent
from apps.scheduling.tests.temporary_access_managed.fixtures import (
    NOT_OWNED_MESSAGE,
    ORGANIZER_EMAIL,
    OrganizerManagedParticipantCase,
)


class SharedAddressTests(OrganizerManagedParticipantCase):
    def test_two_people_share_the_organizer_address_without_any_email(self):
        contact_count = ContactEmail.objects.count()
        first = self.add_managed("Grandma Ruth", phone="+1 (555) 123-4567")
        second = self.add_managed("Uncle Bob")
        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(second.status_code, 201, second.data)

        self.assert_managed_row(
            first.data["participant"], name="Grandma Ruth", phone="+1 (555) 123-4567"
        )
        self.assert_managed_row(second.data["participant"], name="Uncle Bob")
        for response in (first, second):
            self.assertTrue(response.data["created"])
            self.assertFalse(response.data["restored"])
            self.assertTrue(response.data["memberCreated"])
            self.assertFalse(response.data["idempotent"])
            self.assertEqual(response.data["autoInvitedCount"], 0)
            self.assertEqual(response.data["deliveryRequest"]["recipientCount"], 0)
        member_ids = {first.data["participant"]["id"], second.data["participant"]["id"]}
        self.assertEqual(len(member_ids), 2)
        participants = Participant.objects.filter(event=self.event, organizer_managed=True)
        self.assertEqual(participants.count(), 2)
        self.assertEqual({str(item.member_id) for item in participants}, member_ids)
        self.assertEqual(
            set(participants.values_list("contact_email", flat=True)),
            {ORGANIZER_EMAIL},
        )

        self.assertEqual(ContactEmail.objects.count(), contact_count)
        Member = get_user_model()
        for member_id in member_ids:
            member = Member.objects.get(pk=member_id)
            self.assertEqual(member.email, "")
            self.assertEqual(member.access_level, Member.AccessLevel.TEMPORARY)
            self.assertTrue(member.is_active)
            self.assertFalse(member.has_usable_password())
            self.assertFalse(member.contact_emails.exists())
            self.assertTrue(
                UserEvent.objects.filter(
                    member=member,
                    event=self.event,
                    role="participant",
                ).exists()
            )

        self.assertEqual(EventInvitation.objects.filter(event=self.event).count(), 0)
        self.assertEqual(EmailDeliveryJob.objects.count(), 0)
        self.assertEqual(EmailDeliveryRequest.objects.filter(event=self.event).count(), 2)
        dispatch_due_email_jobs()
        self.assertEqual(len(mail.outbox), 0)

        rows = {row["name"]: row for row in self.roster_rows()}
        self.assertEqual(set(rows), {"Grandma Ruth", "Uncle Bob"})
        self.assert_managed_row(
            rows["Grandma Ruth"], name="Grandma Ruth", phone="+1 (555) 123-4567"
        )
        self.assert_managed_row(rows["Uncle Bob"], name="Uncle Bob")
        self.assertEqual({row["memberId"] for row in rows.values()}, member_ids)
        roster = self.organizer_client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(roster.status_code, 200)
        self.assertEqual(
            [
                (row["email"], row["phone"], row["organizerManaged"])
                for row in roster.data["participants"]
            ],
            [(ORGANIZER_EMAIL, "+1 (555) 123-4567", True), (ORGANIZER_EMAIL, "", True)],
        )

    def test_idempotent_replay_and_reuse_of_a_managed_person(self):
        key = uuid.uuid4()
        created = self.add_managed("Grandma Ruth", key=key, phone="555-123-4567")
        self.assertEqual(created.status_code, 201, created.data)
        participant_id = created.data["participant"]["id"]

        replay = self.add_managed("Grandma Ruth", key=key, phone="555-123-4567")
        self.assertEqual(replay.status_code, 200, replay.data)
        self.assertEqual(replay.data["participant"]["id"], participant_id)
        self.assertTrue(replay.data["idempotent"])
        self.assertFalse(replay.data["created"])
        self.assertFalse(replay.data["restored"])
        self.assertFalse(replay.data["memberCreated"])
        self.assertEqual(
            replay.data["deliveryRequest"]["id"],
            created.data["deliveryRequest"]["id"],
        )
        self.assertEqual(EmailDeliveryRequest.objects.filter(event=self.event).count(), 1)

        reused = self.add_managed("grandma ruth", phone="555-123-4567")
        self.assertEqual(reused.status_code, 200, reused.data)
        self.assertEqual(reused.data["participant"]["id"], participant_id)
        self.assertEqual(reused.data["participant"]["name"], "Grandma Ruth")
        self.assertFalse(reused.data["created"])
        self.assertFalse(reused.data["restored"])
        self.assertFalse(reused.data["idempotent"])
        self.assertEqual(EmailDeliveryRequest.objects.filter(event=self.event).count(), 2)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)

        for label, fields in (
            ("name", {"phone": "555-123-4567", "organizerManaged": True}),
            ("phone", {"phone": "555-123-9999", "organizerManaged": True}),
            ("flag", {"phone": "555-123-4567", "organizerManaged": False}),
        ):
            with self.subTest(label=label):
                name = "Grandma Ruthie" if label == "name" else "Grandma Ruth"
                conflict = self.add_person(name, key=key, **fields)
                self.assertEqual(conflict.status_code, 409, conflict.data)
                self.assertEqual(
                    conflict.data["error"],
                    "This idempotency key was already used with different participant details.",
                )
                self.assertNotIn("errorCode", conflict.data)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)

    def test_a_blank_email_files_the_person_under_the_organizer_primary_address(self):
        ContactEmail.objects.create(
            member=self.organizer,
            email_address="alias@example.com",
            email_type="secondary",
            verified=True,
        )
        created = self.add_managed("Grandma Ruth", email="")
        self.assertEqual(created.status_code, 201, created.data)
        self.assert_managed_row(created.data["participant"], name="Grandma Ruth")
        self.assertEqual(created.data["autoInvitedCount"], 0)
        participant = Participant.objects.get(event=self.event, organizer_managed=True)
        self.assertEqual(participant.contact_email, ORGANIZER_EMAIL)
        self.assertFalse(EventInvitation.objects.filter(event=self.event).exists())

        # Typing the primary address (or leaving the key out) finds the same person.
        for label, fields in (("typed", {}), ("missing", {"email": None})):
            with self.subTest(label=label):
                again = self.add_managed("grandma ruth", **fields)
                self.assertEqual(again.status_code, 200, again.data)
                self.assertEqual(again.data["participant"]["id"], created.data["participant"]["id"])
        # The secondary address files a separate person of the same name.
        alias = self.add_managed("Grandma Ruth", email="alias@example.com")
        self.assertEqual(alias.status_code, 201, alias.data)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 2)

        # Without the flag a blank email is still refused.
        refused = self.add_person("Cousin", email="")
        self.assertEqual(refused.status_code, 400, refused.data)
        self.assertEqual(refused.data["error"], "Enter a valid email address.")
        # With no verified address of their own there is nowhere to file them.
        ContactEmail.objects.filter(member=self.organizer).update(verified=False)
        orphaned = self.add_managed("Uncle Bob", email="")
        self.assertEqual(orphaned.status_code, 400, orphaned.data)
        self.assertEqual(orphaned.data["error"], NOT_OWNED_MESSAGE)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 2)
