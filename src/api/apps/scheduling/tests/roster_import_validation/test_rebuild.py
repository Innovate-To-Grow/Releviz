from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant
from apps.scheduling.services.roster_writes.rebuild import _rebuild_event_roster
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class RebuildTests(RosterImportDatabaseEdgeCase):
    def test_rebuild_without_temporary_challenges_uses_the_empty_cleanup_path(self):
        self.assertFalse(self.event.result_invalidations.exists())
        _rebuild_event_roster(self.event, timezone.now())
        self.assertEqual(self.event.status, Event.Status.ACTIVE)
        self.assertEqual(self.event.version, 2)

    def test_rebuild_deletes_the_members_backing_organizer_managed_people(self):
        Member = type(self.organizer)
        backing = Member(
            email="",
            first_name="Managed",
            is_active=True,
            access_level=Member.AccessLevel.TEMPORARY,
        )
        backing.set_unusable_password()
        backing.save()
        Participant.objects.create(
            event=self.event,
            member=backing,
            participant_name="Managed",
            contact_email=self.organizer.email,
            contact_phone="555-010-2000",
            organizer_managed=True,
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        regular = create_member("regular-rebuild-edge@example.com")
        Participant.objects.create(
            event=self.event,
            member=regular,
            participant_name="Regular",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )

        batch = self.preview("name,email,phone\nRebuilt,rebuilt-edge@example.com,555-010-3000")
        rebuilt = self.commit(batch, mode="rebuild", confirmationCode=self.event.code)
        self.assertEqual(rebuilt.status_code, 201, rebuilt.data)
        self.assertFalse(Member.objects.filter(pk=backing.pk).exists())
        self.assertTrue(Member.objects.filter(pk=regular.pk).exists())
        self.assertEqual(
            list(self.event.participants.values_list("participant_name", "contact_phone")),
            [("Rebuilt", "555-010-3000")],
        )
