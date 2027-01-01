from django.conf import settings
from django.test import SimpleTestCase


class SidebarTests(SimpleTestCase):
    def test_sidebar_navigation_starts_with_priority_groups(self):
        navigation = settings.UNFOLD["SIDEBAR"]["navigation"]
        group_titles = [section["title"] for section in navigation]

        self.assertEqual(
            group_titles,
            [
                "Scheduling",
                "Email Delivery",
                "Members & Authentication",
                "Site Settings",
            ],
        )

    def test_sidebar_exposes_at_most_one_entry_for_each_tab_group(self):
        sidebar_links = []
        for section in settings.UNFOLD["SIDEBAR"]["navigation"]:
            for item in section["items"]:
                sidebar_links.append((section["title"], item["title"], item["link"]))

        for tab in settings.UNFOLD["TABS"]:
            tab_key = tab.get("page") or ", ".join(tab.get("models", []))
            tab_links = {item["link"] for item in tab["items"]}
            exposed_items = [
                (section_title, item_title, link)
                for section_title, item_title, link in sidebar_links
                if link in tab_links
            ]

            with self.subTest(tab=tab_key):
                self.assertLessEqual(
                    len(exposed_items),
                    1,
                    f"Tab group exposes multiple sidebar entries: {exposed_items}",
                )

    def test_site_settings_navigation_uses_aws_credentials_entry(self):
        navigation = settings.UNFOLD["SIDEBAR"]["navigation"]
        site_settings_section = next(
            section for section in navigation if section["title"] == "Site Settings"
        )
        self.assertEqual(
            [(item["title"], item["link"]) for item in site_settings_section["items"]],
            [("AWS Credentials", "/admin/core/awscredentialconfig/")],
        )

    def test_members_navigation_uses_members_entry(self):
        navigation = settings.UNFOLD["SIDEBAR"]["navigation"]
        members_section = next(
            section for section in navigation if section["title"] == "Members & Authentication"
        )
        self.assertEqual(
            [(item["title"], item["link"]) for item in members_section["items"]],
            [("Members", "/admin/authn/member/")],
        )

    def test_email_delivery_navigation_uses_providers_entry(self):
        navigation = settings.UNFOLD["SIDEBAR"]["navigation"]
        email_section = next(
            section for section in navigation if section["title"] == "Email Delivery"
        )
        self.assertEqual(
            [(item["title"], item["link"]) for item in email_section["items"]],
            [("AWS SES Providers", "/admin/mail/emailproviderconfig/")],
        )

    def test_scheduling_navigation_uses_one_entry_for_the_tab_group(self):
        navigation = settings.UNFOLD["SIDEBAR"]["navigation"]
        scheduling_section = next(
            section for section in navigation if section["title"] == "Scheduling"
        )
        self.assertEqual(len(scheduling_section["items"]), 1)
        scheduling_entry = scheduling_section["items"][0]
        self.assertEqual(scheduling_entry["title"], "Events")
        self.assertEqual(scheduling_entry["link"], "/admin/scheduling/event/")
