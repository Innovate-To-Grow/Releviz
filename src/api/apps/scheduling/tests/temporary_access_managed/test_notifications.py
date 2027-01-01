import uuid

from django.contrib.auth import get_user_model
from django.core import mail

from apps.authn.tests.support.members import create_member
from apps.mail.services import dispatch_due_email_jobs
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.services.finalization import final_notification_recipients
from apps.scheduling.services.invitations import enqueue_manual_reminders
from apps.scheduling.tests.temporary_access_managed.fixtures import (
    ORGANIZER_EMAIL,
    OrganizerManagedParticipantCase,
)


class NotificationsTests(OrganizerManagedParticipantCase):
    def test_final_notifications_and_reminders_skip_managed_people(self):
        self.assertEqual(self.add_managed("Grandma Ruth").status_code, 201)
        third = self.add_person("Third Person", email="third@example.com")
        self.assertEqual(third.status_code, 201, third.data)
        dispatch_due_email_jobs()
        self.assertEqual([message.to for message in mail.outbox], [["third@example.com"]])
        self.assertIsNotNone(
            EventInvitation.objects.get(event=self.event, email="third@example.com").first_sent_at
        )

        self.assertEqual(final_notification_recipients(self.event), ["third@example.com"])
        reminders = enqueue_manual_reminders(
            event=self.event,
            requested_by=self.organizer,
            idempotency_key=uuid.uuid4(),
        )
        self.assertEqual(reminders["request"].recipient_count, 1)
        self.assertEqual([job.recipient for job in reminders["jobs"]], ["third@example.com"])
        dispatch_due_email_jobs()
        self.assertEqual(len(mail.outbox), 2)
        self.assertNotIn([ORGANIZER_EMAIL], [message.to for message in mail.outbox])

    def test_hidden_managed_people_are_restored_by_re_adding_or_unhiding(self):
        created = self.add_managed("Grandma Ruth", phone="555-123-4567")
        self.assertEqual(created.status_code, 201, created.data)
        member_id = created.data["participant"]["id"]
        version = created.data["participant"]["version"]
        member_count = get_user_model().objects.count()
        update_url = f"/events/participants/update?code={self.event.code}&participantId={member_id}"

        hidden = self.organizer_client.delete(update_url)
        self.assertEqual(hidden.status_code, 200, hidden.data)
        self.assertTrue(Participant.objects.get(member_id=member_id).hidden)
        self.assertEqual([row["memberId"] for row in self.roster_rows()], [])

        restored = self.add_managed("GRANDMA RUTH")
        self.assertEqual(restored.status_code, 200, restored.data)
        self.assertEqual(restored.data["participant"]["id"], member_id)
        self.assertTrue(restored.data["restored"])
        self.assertFalse(restored.data["created"])
        self.assertFalse(restored.data["memberCreated"])
        self.assertEqual(restored.data["participant"]["name"], "GRANDMA RUTH")
        self.assertEqual(restored.data["participant"]["phone"], "555-123-4567")
        self.assertEqual(restored.data["participant"]["hidden"], 0)
        self.assertEqual(restored.data["participant"]["version"], version + 2)
        self.assertEqual(get_user_model().objects.count(), member_count)
        self.assertEqual([row["memberId"] for row in self.roster_rows()], [member_id])

        self.assertEqual(self.organizer_client.delete(update_url).status_code, 200)
        unhidden = self.organizer_client.put(f"{update_url.replace('/update?', '/update/unhide?')}")
        self.assertEqual(unhidden.status_code, 200, unhidden.data)
        self.assertEqual(unhidden.data["participant"]["hidden"], 0)
        self.assertEqual(unhidden.data["participant"]["version"], version + 4)

        self.assertEqual(self.organizer_client.delete(update_url).status_code, 200)
        same_name = self.add_managed("GRANDMA RUTH")
        self.assertEqual(same_name.status_code, 200, same_name.data)
        self.assertTrue(same_name.data["restored"])
        self.assertEqual(same_name.data["participant"]["version"], version + 6)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)
        self.assertEqual(EventInvitation.objects.filter(event=self.event).count(), 0)

    def test_roster_rebuild_removes_managed_people_and_their_members(self):
        first = self.add_managed("Grandma Ruth")
        second = self.add_managed("Uncle Bob")
        managed_member_ids = [first.data["participant"]["id"], second.data["participant"]["id"]]
        self.assertEqual(get_user_model().objects.filter(pk__in=managed_member_ids).count(), 2)

        preview = self.organizer_client.post(
            f"/events/roster-imports?code={self.event.code}",
            {
                "sourceType": "paste",
                "pastedText": "name,email\nReplacement,replacement@example.com",
            },
            format="json",
        )
        self.assertEqual(preview.status_code, 201, preview.data)
        rebuilt = self.organizer_client.post(
            f"/events/roster-imports/{preview.data['import']['id']}/commit?code={self.event.code}",
            {
                "mode": "rebuild",
                "idempotencyKey": str(uuid.uuid4()),
                "confirmationCode": self.event.code,
            },
            format="json",
        )
        self.assertEqual(rebuilt.status_code, 201, rebuilt.data)
        self.assertEqual(
            list(self.event.participants.values_list("participant_name", flat=True)),
            ["Replacement"],
        )
        self.assertFalse(get_user_model().objects.filter(pk__in=managed_member_ids).exists())
        self.assertTrue(get_user_model().objects.filter(pk=self.organizer.pk).exists())

    def test_event_deletion_removes_the_members_behind_managed_people(self):
        managed_member_id = self.add_managed("Grandma Ruth").data["participant"]["id"]
        invited = create_member("third@example.com", "Third", "Person")
        self.assertEqual(
            self.add_person("Third Person", email="third@example.com").status_code, 201
        )
        self.event.refresh_from_db()

        deleted = self.organizer_client.delete(
            f"/events?code={self.event.code}",
            {
                "expectedVersion": self.event.version,
                "idempotencyKey": str(uuid.uuid4()),
                "confirmation": self.event.code,
            },
            format="json",
        )
        self.assertEqual(deleted.status_code, 200, deleted.data)
        self.assertFalse(Event.objects.filter(pk=self.event.pk).exists())
        Member = get_user_model()
        self.assertFalse(Member.objects.filter(pk=managed_member_id).exists())
        # Real people keep their accounts; only the identity-less backing member goes.
        self.assertTrue(Member.objects.filter(pk=invited.pk).exists())
        self.assertTrue(Member.objects.filter(pk=self.organizer.pk).exists())
