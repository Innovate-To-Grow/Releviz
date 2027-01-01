from unittest.mock import patch

from apps.scheduling.models import Event, Participant, ParticipantGroup
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.tests.roster_groups.fixtures import (
    MEMBERSHIPS,
    RosterGroupTestCase,
    group_entry,
    ungrouped_entry,
)


class DeleteAndPermissionsTests(RosterGroupTestCase):
    def test_patch_and_delete_unknown_or_foreign_groups_are_404(self):
        other_event = self.create_event("GROUPS02", "Other event")
        foreign = ParticipantGroup.objects.create(event=other_event, name="Foreign")
        ParticipantGroup.objects.create(event=self.event, name="Local")

        for group_id in [999999, foreign.pk]:
            with self.subTest(group_id=group_id):
                patched = self.client.patch(
                    self.group_url(group_id), {"name": "Renamed"}, format="json"
                )
                self.assertEqual(patched.status_code, 404)
                self.assertEqual(patched.data, {"error": "Group not found"})
                deleted = self.client.delete(self.group_url(group_id))
                self.assertEqual(deleted.status_code, 404)
                self.assertEqual(deleted.data, {"error": "Group not found"})

        foreign.refresh_from_db()
        self.assertEqual(foreign.name, "Foreign")

    def test_delete_removes_the_group_and_its_memberships_but_keeps_people(self):
        alpha = ParticipantGroup.objects.create(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.create(event=self.event, name="Beta")
        one = self.add_participant("One", groups=["Alpha", "Beta"])
        two = self.add_participant("Two", groups=["Alpha"])
        everywhere = self.add_participant("Everywhere", all_groups=True)
        elsewhere = self.add_participant("Elsewhere", groups=["Beta"])
        self.assertEqual(MEMBERSHIPS.objects.filter(participantgroup=alpha).count(), 2)

        response = self.client.delete(self.group_url(alpha.pk))

        self.assertEqual(response.status_code, 200)
        # Two is left in no group, so the ungrouped row closes the list.
        self.assertEqual(
            response.data,
            {"groups": [group_entry(beta, 3, 1.0), ungrouped_entry(1, 1.0)]},
        )
        self.assertFalse(ParticipantGroup.objects.filter(pk=alpha.pk).exists())
        self.assertFalse(MEMBERSHIPS.objects.filter(participantgroup_id=alpha.pk).exists())
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 4)
        self.assertEqual(self.group_names(one), ["Beta"])
        self.assertEqual(self.group_names(two), [])
        self.assertEqual(self.group_names(elsewhere), ["Beta"])
        # Everyone whose group string listed Alpha, explicitly or through ALL,
        # is bumped exactly once; Elsewhere never listed it.
        self.assertEqual(self.versions(one, two, everywhere, elsewhere), (2, 2, 2, 1))

    def test_delete_surfaces_a_service_error(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")

        with patch(
            "apps.scheduling.endpoints.roster.groups.delete_group",
            side_effect=RosterImportError("Group is locked.", status_code=409),
        ):
            response = self.client.delete(self.group_url(staff.pk))

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data, {"error": "Group is locked."})
        self.assertTrue(ParticipantGroup.objects.filter(pk=staff.pk).exists())

    def test_non_organizer_is_refused_on_every_group_endpoint(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")
        self.authenticate(self.outsider)
        calls = [
            ("get", self.groups_url(), None),
            ("post", self.groups_url(), {"name": "New"}),
            ("patch", self.group_url(staff.pk), {"name": "Renamed"}),
            ("delete", self.group_url(staff.pk), None),
        ]
        for method, url, payload in calls:
            with self.subTest(method=method):
                response = getattr(self.client, method)(url, payload, format="json")
                self.assertEqual(response.status_code, 403)
                self.assertEqual(
                    response.data, {"error": "Only the organizer can manage participants"}
                )
        self.assertEqual(
            list(ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)),
            ["Staff"],
        )

    def test_missing_and_unknown_event_codes(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")
        for code, status, message in [
            ("", 400, "code is required"),
            ("NOPE99", 404, "Event not found"),
        ]:
            calls = [
                ("get", self.groups_url(code=code), None),
                ("post", self.groups_url(code=code), {"name": "New"}),
                ("patch", self.group_url(staff.pk, code=code), {"name": "Renamed"}),
                ("delete", self.group_url(staff.pk, code=code), None),
            ]
            for method, url, payload in calls:
                with self.subTest(code=code, method=method):
                    response = getattr(self.client, method)(url, payload, format="json")
                    self.assertEqual(response.status_code, status)
                    self.assertEqual(response.data, {"error": message})

    def test_inactive_event_allows_reads_but_refuses_writes(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")
        for status in [Event.Status.CLOSED, Event.Status.FINALIZED]:
            self.event.status = status
            self.event.save(update_fields=["status", "updated_at"])
            message = f"Responses cannot change while the event is {status.value}."
            with self.subTest(status=status, method="get"):
                listed = self.client.get(self.groups_url())
                self.assertEqual(listed.status_code, 200)
                self.assertEqual(listed.data, {"groups": [group_entry(staff, 0, None)]})
            calls = [
                ("post", self.groups_url(), {"name": "New"}),
                ("patch", self.group_url(staff.pk), {"name": "Renamed"}),
                ("delete", self.group_url(staff.pk), None),
            ]
            for method, url, payload in calls:
                with self.subTest(status=status, method=method):
                    response = getattr(self.client, method)(url, payload, format="json")
                    self.assertEqual(response.status_code, 409)
                    self.assertEqual(response.data, {"error": message})
        self.assertEqual(
            list(ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)),
            ["Staff"],
        )
