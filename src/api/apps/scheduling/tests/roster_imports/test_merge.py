import uuid

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.scheduling.models import (
    Event,
    EventInvitation,
    EventResultSnapshot,
    Participant,
    RosterImportBatch,
    RosterImportReceipt,
    UserEvent,
    Weight,
)
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class MergeTests(RosterImportApiCase):
    def test_merge_creates_temporary_accounts_reuses_verified_account_and_is_idempotent(self):
        full_member = create_member("verified@example.com", "Verified", "Member")
        preview = self.paste(
            "name,email,group,weight,included\n"
            "Temporary Person,temp@example.com,Guests,0.4,true\n"
            "Known Person,verified@example.com,Faculty,0.9,false\n"
        )
        import_id = preview.data["import"]["id"]
        key = uuid.uuid4()

        committed = self.commit(import_id, key=key)

        self.assertEqual(committed.status_code, 201)
        self.assertFalse(committed.data["idempotent"])
        self.assertEqual(committed.data["autoInvitedCount"], 2)
        self.assertEqual(committed.data["deliveryRequest"]["recipientCount"], 2)
        self.assertEqual(committed.data["receipt"]["createdCount"], 2)
        self.assertEqual(self.event.participants.count(), 2)
        temporary = Participant.objects.select_related("member").get(
            event=self.event,
            member__email="temp@example.com",
        )
        known = Participant.objects.get(event=self.event, member=full_member)
        self.assertEqual(temporary.member.access_level, "temporary")
        self.assertFalse(temporary.member.has_usable_password())
        self.assertEqual(known.participant_name, "Known Person")
        # Imported people start from the event's starting schedule (Available by default).
        for participant in (temporary, known):
            self.assertEqual(participant.availability_inperson, [1, 1])
            self.assertEqual(participant.availability_virtual, [1, 1])
            self.assertFalse(participant.submitted)
        self.assertTrue(
            ContactEmail.objects.filter(
                member=temporary.member,
                email_address="temp@example.com",
                verified=False,
            ).exists()
        )
        self.assertEqual(
            EventInvitation.objects.filter(event=self.event, first_sent_at__isnull=True).count(),
            2,
        )
        self.assertEqual(Weight.objects.get(participant=temporary).weight, 0.4)
        self.assertFalse(Weight.objects.get(participant=known).included)
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, 2)
        snapshot = EventResultSnapshot.objects.get(event=self.event)
        self.assertEqual(snapshot.status, EventResultSnapshot.Status.REFRESHING)
        self.assertEqual(snapshot.requested_revision, 2)
        self.assertEqual(RosterImportBatch.objects.get(pk=import_id).rows.count(), 0)

        replay = self.commit(import_id, key=key)
        self.assertEqual(replay.status_code, 200)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(
            replay.data["deliveryRequest"]["id"],
            committed.data["deliveryRequest"]["id"],
        )
        self.assertEqual(replay.data["autoInvitedCount"], 2)
        self.assertEqual(RosterImportReceipt.objects.count(), 1)
        self.assertEqual(self.event.participants.count(), 2)

        conflict = self.commit(
            import_id,
            mode="rebuild",
            key=key,
            confirmation=self.event.code,
        )
        self.assertEqual(conflict.status_code, 409)

    def test_import_seeds_people_busy_when_the_event_starts_busy(self):
        busy_event = Event.objects.create(
            code="ROSTBUSY",
            name="Busy-start event",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            starting_availability="busy",
        )
        UserEvent.objects.create(member=self.organizer, event=busy_event, role="organizer")
        preview = self.paste("name,email\nBusy Person,busy@example.com\n", event=busy_event)
        committed = self.commit(preview.data["import"]["id"], event=busy_event)
        self.assertEqual(committed.status_code, 201, committed.data)
        participant = Participant.objects.get(event=busy_event, member__email="busy@example.com")
        self.assertEqual(participant.availability_inperson, [0, 0])
        self.assertEqual(participant.availability_virtual, [0, 0])

    def test_merge_stores_phones_and_keeps_them_when_the_sheet_has_none(self):
        first = self.paste(
            "name,email,phone\nPerson,person@example.com,555-010-1000\nOther,other@example.com,\n"
        )
        self.assertEqual(self.commit(first.data["import"]["id"]).status_code, 201)
        person = Participant.objects.get(event=self.event, member__email="person@example.com")
        other = Participant.objects.get(event=self.event, member__email="other@example.com")
        self.assertEqual(person.contact_phone, "555-010-1000")
        self.assertEqual(other.contact_phone, "")
        self.assertFalse(person.organizer_managed)
        self.assertEqual(person.version, 1)

        without_column = self.paste(
            "name,email\nPerson,person@example.com\nOther,other@example.com\n"
        )
        kept = self.commit(without_column.data["import"]["id"])
        self.assertEqual(kept.status_code, 201, kept.data)
        self.assertEqual(kept.data["receipt"]["updatedCount"], 2)
        person.refresh_from_db()
        self.assertEqual(person.contact_phone, "555-010-1000")
        self.assertEqual(person.version, 1)

        empty_and_new = self.paste(
            "name,email,phone\nPerson,person@example.com,\nOther,other@example.com,555-010-2000\n"
        )
        self.assertEqual(self.commit(empty_and_new.data["import"]["id"]).status_code, 201)
        person.refresh_from_db()
        other.refresh_from_db()
        self.assertEqual(person.contact_phone, "555-010-1000")
        self.assertEqual(person.version, 1)
        self.assertEqual(other.contact_phone, "555-010-2000")
        self.assertEqual(other.version, 2)

        replaced = self.paste("name,email,phone\nPerson,person@example.com,555-010-9000\n")
        self.assertEqual(self.commit(replaced.data["import"]["id"]).status_code, 201)
        person.refresh_from_db()
        self.assertEqual(person.contact_phone, "555-010-9000")
        self.assertEqual(person.version, 2)

        rebuilt = self.paste("name,email,phone\nRebuilt,rebuilt@example.com,555-010-4000\n")
        response = self.commit(
            rebuilt.data["import"]["id"],
            mode="rebuild",
            confirmation=self.event.code,
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(
            list(self.event.participants.values_list("participant_name", "contact_phone")),
            [("Rebuilt", "555-010-4000")],
        )
