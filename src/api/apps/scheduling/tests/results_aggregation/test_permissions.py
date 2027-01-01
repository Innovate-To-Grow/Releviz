from django.test import TestCase

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant, Weight
from apps.scheduling.permissions import (
    can_view_event_results,
    canonical_view_permission,
    participant_for_user,
    visible_participants_for_user,
)


class SchedulingPermissionTests(TestCase):
    def setUp(self):
        self.organizer = create_member("organizer-access@example.com", "Org", "Owner")
        self.first = create_member("first-access@example.com", "First", "Person")
        self.second = create_member("second-access@example.com", "Second", "Person")
        self.unsubmitted = create_member("draft-access@example.com", "Draft", "Person")
        self.hidden_member = create_member("hidden-access@example.com", "Hidden", "Person")
        self.excluded_member = create_member("excluded-access@example.com", "Excluded", "Person")
        self.invalid_member = create_member("invalid-access@example.com", "Invalid", "Person")
        self.unrelated = create_member("unrelated-access@example.com", "Unrelated", "Person")
        self.event = Event.objects.create(
            code="ACCESS1",
            name="Access",
            organizer=self.organizer,
            mode="inperson",
            start_minutes=9 * 60,
            end_minutes=10 * 60 + 45,
            slot_minutes=15,
            days=[1],
            participant_view_permission="own_only",
        )
        self.participants = {}
        for member, submitted, hidden, values in [
            (self.first, True, False, [1] * 7),
            (self.second, True, False, [0.5] * 7),
            (self.unsubmitted, False, False, [0] * 7),
            (self.hidden_member, True, True, [1] * 7),
            (self.excluded_member, True, False, [1] * 7),
            (self.invalid_member, True, False, [1]),
        ]:
            self.participants[member.pk] = Participant.objects.create(
                event=self.event,
                member=member,
                participant_name=member.display_name(),
                availability_inperson=values,
                availability_virtual=[0] * 7,
                submitted=submitted,
                hidden=hidden,
            )
        Weight.objects.create(
            event=self.event,
            participant=self.participants[self.excluded_member.pk],
            included=False,
        )

    def ids(self, participants):
        return {participant.member_id for participant in participants}

    def test_permission_modes_and_excluded_participant_semantics(self):
        self.assertEqual(canonical_view_permission(self.event), "own_only")
        self.event.participant_view_permission = "all"
        self.assertEqual(canonical_view_permission(self.event), "all_after_submit")
        self.event.participant_view_permission = "own_only"

        first_participant = participant_for_user(self.event, self.first)
        self.assertEqual(first_participant, self.participants[self.first.pk])
        self.assertIsNone(participant_for_user(self.event, self.unrelated))

        organizer_visible = visible_participants_for_user(self.event, self.organizer)
        self.assertNotIn(self.hidden_member.pk, self.ids(organizer_visible))
        organizer_all = visible_participants_for_user(
            self.event,
            self.organizer,
            include_hidden=True,
        )
        self.assertIn(self.hidden_member.pk, self.ids(organizer_all))
        self.assertTrue(can_view_event_results(self.event, self.organizer))

        self.assertIsNone(visible_participants_for_user(self.event, self.unrelated))
        self.assertFalse(can_view_event_results(self.event, self.unrelated))

        # Group availability is the organizer's view: whatever the stored
        # setting says, every participant sees only themselves.
        for permission in ("own_only", "all_after_submit", "realtime"):
            self.event.participant_view_permission = permission
            self.event.save(update_fields=["participant_view_permission"])
            for member in (
                self.first,
                self.unsubmitted,
                self.hidden_member,
                self.excluded_member,
            ):
                with self.subTest(permission=permission, member=member.email):
                    self.assertEqual(
                        self.ids(visible_participants_for_user(self.event, member)),
                        {member.pk},
                    )
                    self.assertFalse(can_view_event_results(self.event, member))
