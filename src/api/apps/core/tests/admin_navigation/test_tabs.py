from django.conf import settings
from django.contrib import admin
from django.test import SimpleTestCase
from django.urls import resolve


class TabsTests(SimpleTestCase):
    def test_scheduling_pages_are_grouped_under_tabs(self):
        tabs = settings.UNFOLD["TABS"]
        scheduling_tab = next(tab for tab in tabs if "scheduling.event" in tab.get("models", []))

        self.assertEqual(
            scheduling_tab["models"],
            [
                "scheduling.event",
                "scheduling.participant",
                "scheduling.weight",
                "scheduling.userevent",
                "scheduling.eventinvitation",
            ],
        )
        self.assertEqual(
            scheduling_tab["items"],
            [
                {"title": "Events", "link": "/admin/scheduling/event/"},
                {"title": "Participants", "link": "/admin/scheduling/participant/"},
                {"title": "Weights", "link": "/admin/scheduling/weight/"},
                {"title": "User Events", "link": "/admin/scheduling/userevent/"},
                {"title": "Invitations", "link": "/admin/scheduling/eventinvitation/"},
            ],
        )

    def test_authn_pages_are_grouped_under_member_tabs(self):
        tabs = settings.UNFOLD["TABS"]
        members_tab = next(tab for tab in tabs if "authn.member" in tab.get("models", []))

        self.assertEqual(
            members_tab["models"],
            [
                "authn.member",
                "authn.contactemail",
            ],
        )
        self.assertEqual(
            members_tab["items"],
            [
                {"title": "Members", "link": "/admin/authn/member/"},
                {"title": "Emails", "link": "/admin/authn/contactemail/"},
            ],
        )

    def test_site_settings_pages_are_grouped_under_site_settings_tabs(self):
        tabs = settings.UNFOLD["TABS"]
        site_settings_tab = next(
            tab for tab in tabs if "core.awscredentialconfig" in tab.get("models", [])
        )

        self.assertEqual(
            site_settings_tab["models"],
            ["core.awscredentialconfig", "authn.rsakeypair"],
        )
        self.assertEqual(
            site_settings_tab["items"],
            [
                {
                    "title": "AWS Credentials",
                    "link": "/admin/core/awscredentialconfig/",
                },
                {"title": "RSA Keypairs", "link": "/admin/authn/rsakeypair/"},
            ],
        )

    def test_mail_pages_are_grouped_under_email_delivery_tabs(self):
        tabs = settings.UNFOLD["TABS"]
        mail_tab = next(tab for tab in tabs if "mail.emailproviderconfig" in tab.get("models", []))

        self.assertEqual(
            mail_tab["models"],
            ["mail.emailproviderconfig", "mail.emailmessagelog"],
        )
        self.assertEqual(
            mail_tab["items"],
            [
                {"title": "Email Providers", "link": "/admin/mail/emailproviderconfig/"},
                {"title": "Email Logs", "link": "/admin/mail/emailmessagelog/"},
            ],
        )

    def test_no_stale_model_references_in_tabs(self):
        """Verify no tabs reference deleted models (gmailaccessaccount, etc.)."""
        tabs = settings.UNFOLD["TABS"]
        for tab in tabs:
            models_str = ", ".join(tab.get("models", []))
            self.assertNotIn("core.gmailaccessaccount", models_str)
            self.assertNotIn("core.emailserviceconfig", models_str)
            self.assertNotIn("core.googlecredentialconfig", models_str)
            self.assertNotIn("authn.membersheetsyncconfig", models_str)
            self.assertNotIn("authn.membersheetsynclog", models_str)
            self.assertNotIn("auth.group", models_str)

    def test_no_stale_model_references_in_sidebar(self):
        """Verify no sidebar items reference deleted model admin URLs."""
        all_links = set()
        for section in settings.UNFOLD["SIDEBAR"]["navigation"]:
            for item in section["items"]:
                all_links.add(item["link"])

        self.assertNotIn("/admin/core/emailserviceconfig/", all_links)
        self.assertNotIn("/admin/core/gmailaccessaccount/", all_links)
        self.assertNotIn("/admin/auth/group/", all_links)
        self.assertNotIn("/admin/core/googlecredentialconfig/", all_links)
        self.assertNotIn("/admin/authn/membersheetsyncconfig/", all_links)
        self.assertNotIn("/admin/authn/membersheetsynclog/", all_links)

    def test_navigation_links_and_tab_models_are_registered(self):
        registered_models = {model._meta.label_lower for model in admin.site._registry}
        for tab in settings.UNFOLD["TABS"]:
            for model_label in tab.get("models", []):
                with self.subTest(model=model_label):
                    self.assertIn(model_label, registered_models)

        for collection in (
            settings.UNFOLD["SIDEBAR"]["navigation"],
            settings.UNFOLD["TABS"],
        ):
            for section in collection:
                for item in section["items"]:
                    with self.subTest(link=item["link"]):
                        match = resolve(item["link"])
                        self.assertEqual(match.namespace, "admin")
                        self.assertTrue(match.url_name.endswith("_changelist"))
