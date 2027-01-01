from django.test import TestCase

from apps.scheduling.services.roster_imports.mapping import auto_mapping


class RosterImportHeaderTests(TestCase):
    def test_plural_headers_map_to_their_field(self):
        self.assertEqual(
            auto_mapping(["Names", "Emails", "Groups", "Phones", "Weights"]),
            {"name": 0, "email": 1, "group": 2, "phone": 3, "weight": 4},
        )
        self.assertEqual(auto_mapping(["Name", "Email", "Teams"])["group"], 2)
        self.assertEqual(auto_mapping(["Name", "Email", "Team names"])["group"], 2)
        # A plural of something that is not an alias stays unmapped.
        self.assertEqual(auto_mapping(["Name", "Email", "Status"]), {"name": 0, "email": 1})
