"""Admin request and contact email fixtures."""

from __future__ import annotations

from django.contrib.admin.sites import AdminSite
from django.contrib.messages.storage.fallback import FallbackStorage
from django.test import RequestFactory, TestCase

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import member_with_optional_contact


def _request(user, *, method="get", data=None):
    request = getattr(RequestFactory(), method)("/admin/", data or {})
    request.user = user
    request.session = {}
    request._messages = FallbackStorage(request)
    return request


class ContactEmailAdminBranchCase(TestCase):
    def setUp(self):
        from apps.authn.admin.contact_email import ContactEmailAdmin

        self.site = AdminSite()
        self.admin_user = member_with_optional_contact(
            email="admin@example.com",
            is_active=True,
            is_staff=True,
            is_superuser=True,
        )
        self.member = member_with_optional_contact(is_active=True)
        self.model_admin = ContactEmailAdmin(ContactEmail, self.site)
