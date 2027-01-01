from apps.scheduling.models import ParticipantGroup
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase, group_entry


class ListAndCreateTests(RosterGroupTestCase):
    def test_get_lists_every_group_in_name_order_including_empty_ones(self):
        alpha = ParticipantGroup.objects.create(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.create(event=self.event, name="beta")
        zed = ParticipantGroup.objects.create(event=self.event, name="Zed")
        self.add_participant("One", groups=["Alpha"])
        self.add_participant("Two", groups=["Alpha"])
        self.add_participant("Three", groups=["beta"], weight=0.4)

        response = self.client.get(self.groups_url())

        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response["Cache-Control"])
        self.assertEqual(
            response.data,
            {
                "groups": [
                    group_entry(alpha, 2, 1.0),
                    group_entry(beta, 1, 0.4),
                    group_entry(zed, 0, None),
                ]
            },
        )

    def test_post_creates_a_group_and_returns_the_full_list(self):
        alpha = ParticipantGroup.objects.create(event=self.event, name="Alpha")
        self.add_participant("One", groups=["Alpha"])

        response = self.client.post(self.groups_url(), {"name": "  Staff  "}, format="json")

        self.assertEqual(response.status_code, 201)
        staff = ParticipantGroup.objects.get(event=self.event, name="Staff")
        self.assertEqual(
            response.data,
            {
                "group": group_entry(staff, 0, None),
                "groups": [group_entry(alpha, 1, 1.0), group_entry(staff, 0, None)],
            },
        )

    def test_post_duplicate_name_is_refused_with_the_existing_spelling(self):
        ParticipantGroup.objects.create(event=self.event, name="Faculty")

        for name in ["faculty", "FACULTY", " Faculty "]:
            with self.subTest(name=name):
                response = self.client.post(self.groups_url(), {"name": name}, format="json")
                self.assertEqual(response.status_code, 409)
                self.assertEqual(response.data, {"error": "A group named Faculty already exists."})
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

    def test_post_rejects_reserved_blank_separator_and_long_names(self):
        cases = [
            ({"name": "ALL"}, "ALL is reserved for every group."),
            ({"name": "all"}, "ALL is reserved for every group."),
            ({"name": " aLl "}, "ALL is reserved for every group."),
            ({"name": "A;B"}, "Group names cannot contain ; or ,."),
            ({"name": "A,B"}, "Group names cannot contain ; or ,."),
            ({"name": ""}, "Group name is required."),
            ({"name": "   "}, "Group name is required."),
            ({"name": None}, "Group name is required."),
            ({}, "Group name is required."),
            ({"name": "x" * 101}, "group is too long (max 100)."),
        ]
        for payload, message in cases:
            with self.subTest(payload=payload):
                response = self.client.post(self.groups_url(), payload, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data, {"error": message})
        self.assertFalse(ParticipantGroup.objects.filter(event=self.event).exists())

        boundary = self.client.post(self.groups_url(), {"name": "y" * 100}, format="json")
        self.assertEqual(boundary.status_code, 201)
        self.assertEqual(boundary.data["group"]["name"], "y" * 100)
