"""Remembered account cookies for the admin login."""

from django.core.cache import cache
from django.http import HttpResponse
from django.test import TestCase

from apps.authn.endpoints.admin.login_helpers import LAST_ADMIN_LOGIN_COOKIE_NAME
from apps.authn.models import ContactEmail, Member
from apps.authn.models.security import EmailAuthChallenge

LOGIN_URL = "/admin/login/"


PURPOSE = EmailAuthChallenge.Purpose.ADMIN_LOGIN


def _signed_cookie_value(value):
    # Use Django's public cookie API so the test follows its current signing salt.
    response = HttpResponse()
    response.set_signed_cookie(LAST_ADMIN_LOGIN_COOKIE_NAME, value)
    return response.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME].value


class RememberedAdminCase(TestCase):
    def setUp(self):
        cache.clear()
        self.staff = Member.objects.create_user(
            password="testpass123",
            first_name="Staff",
            last_name="Admin",
            is_staff=True,
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.staff,
            email_address="admin@example.com",
            email_type="primary",
            verified=True,
        )

    def tearDown(self):
        cache.clear()

    def _set_remembered_cookie(self, member=None):
        member = member or self.staff
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _signed_cookie_value(str(member.pk))
