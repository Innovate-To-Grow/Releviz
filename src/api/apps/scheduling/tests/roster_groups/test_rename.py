from apps.scheduling.models import ParticipantGroup
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase, group_entry


class RenameTests(RosterGroupTestCase):
    def test_patch_renames_a_group_in_place(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")
        other = ParticipantGroup.objects.create(event=self.event, name="Other")
        one = self.add_participant("One", groups=["Staff"], weight=0.5)
        everywhere = self.add_participant("Everywhere", all_groups=True, weight=0.5)
        elsewhere = self.add_participant("Elsewhere", groups=["Other"])

        response = self.client.patch(self.group_url(staff.pk), {"name": " Team "}, format="json")

        self.assertEqual(response.status_code, 200)
        staff.refresh_from_db()
        self.assertEqual(staff.name, "Team")
        self.assertEqual(
            response.data,
            {
                "group": group_entry(staff, 2, 0.5),
                "groups": [group_entry(other, 2, None), group_entry(staff, 2, 0.5)],
            },
        )
        self.assertEqual(self.group_names(one), ["Team"])
        # The rename changes the group string of every member, explicit or via
        # ALL, so their versions move once; Elsewhere never showed the name.
        self.assertEqual(self.versions(one, everywhere, elsewhere), (2, 2, 1))

        cased = self.client.patch(self.group_url(staff.pk), {"name": "TEAM"}, format="json")
        self.assertEqual(cased.status_code, 200)
        self.assertEqual(cased.data["group"]["name"], "TEAM")
        # A case-only rename still rewrites the string everyone sees.
        self.assertEqual(self.versions(one, everywhere, elsewhere), (3, 3, 1))

        same = self.client.patch(self.group_url(staff.pk), {"name": " TEAM "}, format="json")
        self.assertEqual(same.status_code, 200)
        self.assertEqual(same.data["group"]["name"], "TEAM")
        # The identical name changes nothing, so nobody is bumped.
        self.assertEqual(self.versions(one, everywhere, elsewhere), (3, 3, 1))
        staff.refresh_from_db()
        self.assertEqual(staff.name, "TEAM")

    def test_patch_allows_a_case_only_rename_and_an_identical_name(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="staff")
        self.add_participant("One", groups=["staff"])

        response = self.client.patch(self.group_url(staff.pk), {"name": "Staff"}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["group"], group_entry(staff, 1, 1.0) | {"name": "Staff"})
        staff.refresh_from_db()
        self.assertEqual(staff.name, "Staff")

        same = self.client.patch(self.group_url(staff.pk), {"name": "Staff"}, format="json")
        self.assertEqual(same.status_code, 200)
        self.assertEqual(same.data["group"]["name"], "Staff")
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

    def test_patch_onto_another_groups_name_is_refused_and_never_merges(self):
        alpha = ParticipantGroup.objects.create(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.create(event=self.event, name="Beta")
        one = self.add_participant("One", groups=["Alpha"])
        two = self.add_participant("Two", groups=["Beta"])

        for name in ["Alpha", "alpha", " ALPHA "]:
            with self.subTest(name=name):
                response = self.client.patch(self.group_url(beta.pk), {"name": name}, format="json")
                self.assertEqual(response.status_code, 409)
                self.assertEqual(response.data, {"error": "A group named Alpha already exists."})

        beta.refresh_from_db()
        self.assertEqual(beta.name, "Beta")
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)
        self.assertEqual(self.group_names(one), ["Alpha"])
        self.assertEqual(self.group_names(two), ["Beta"])
        self.assertEqual(alpha.participants.count(), 1)

    def test_patch_rejects_invalid_names(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")
        cases = [
            ({"name": ""}, "Group name is required."),
            ({}, "Group name is required."),
            ({"name": "ALL"}, "ALL is reserved for every group."),
            ({"name": "a;b"}, "Group names cannot contain ; or ,."),
            ({"name": "a,b"}, "Group names cannot contain ; or ,."),
            ({"name": "z" * 101}, "group is too long (max 100)."),
        ]
        for payload, message in cases:
            with self.subTest(payload=payload):
                response = self.client.patch(self.group_url(staff.pk), payload, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data, {"error": message})
        staff.refresh_from_db()
        self.assertEqual(staff.name, "Staff")
