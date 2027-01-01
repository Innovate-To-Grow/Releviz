"""Direct unit tests for authn admin actions and helper methods.

These call admin action methods directly via a RequestFactory request wired
with message storage, sidestepping the confirm-on-save flow.
"""

from django.contrib.admin.sites import AdminSite
from django.contrib.messages.storage.fallback import FallbackStorage
from django.test import RequestFactory, TestCase

from apps.authn.models import ContactEmail, Member


def _request(rf, user, method="get", path="/admin/", data=None):
    req = getattr(rf, method)(path, data or {})
    req.user = user
    req.session = {}
    req._messages = FallbackStorage(req)
    return req


class _AdminTestBase(TestCase):
    def setUp(self):
        self.rf = RequestFactory()
        self.site = AdminSite()
        self.admin_user = Member.objects.create_superuser(
            password="admin123", first_name="Admin", last_name="User", is_staff=True, is_active=True
        )
        ContactEmail.objects.create(
            member=self.admin_user,
            email_address="admin@example.com",
            email_type="primary",
            verified=True,
        )

    def _messages(self, request):
        return [str(m) for m in request._messages]
