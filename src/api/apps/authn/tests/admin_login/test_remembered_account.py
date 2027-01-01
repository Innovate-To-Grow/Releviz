from unittest.mock import patch

from django.core.cache import cache
from django.test import RequestFactory, TestCase, override_settings

from apps.authn.endpoints.admin.login_helpers import (
    LAST_ADMIN_LOGIN_COOKIE_NAME,
    get_admin_login_member,
    get_last_admin_login_member,
)
from apps.authn.models import ContactEmail, Member
from apps.authn.tests.admin_login.cookie_fixtures import (
    LOGIN_URL,
    RememberedAdminCase,
    _signed_cookie_value,
)


@override_settings(ROOT_URLCONF="config.urls")
class AdminLoginHelpersTest(TestCase):
    def setUp(self):
        cache.clear()
        self.rf = RequestFactory()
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

    def test_get_admin_login_member_invalid_uuid_in_session(self):
        request = self.rf.post(LOGIN_URL)
        request.session = {"admin_login_member_id": "not-a-uuid"}
        self.assertIsNone(get_admin_login_member(request))

    def test_get_admin_login_member_no_session(self):
        request = self.rf.post(LOGIN_URL)
        request.session = {}
        self.assertIsNone(get_admin_login_member(request))

    def test_get_last_admin_login_member_invalid_uuid_cookie(self):
        self.client.cookies[LAST_ADMIN_LOGIN_COOKIE_NAME] = _signed_cookie_value("not-a-uuid")
        request = self.rf.get(LOGIN_URL)
        request.COOKIES[LAST_ADMIN_LOGIN_COOKIE_NAME] = _signed_cookie_value("not-a-uuid")
        self.assertIsNone(get_last_admin_login_member(request))

    def test_get_last_admin_login_member_unknown_member(self):
        import uuid

        request = self.rf.get(LOGIN_URL)
        request.COOKIES[LAST_ADMIN_LOGIN_COOKIE_NAME] = _signed_cookie_value(str(uuid.uuid4()))
        self.assertIsNone(get_last_admin_login_member(request))


@override_settings(ROOT_URLCONF="config.urls")
class AdminRememberedPasswordTest(RememberedAdminCase):
    def test_remembered_password_success(self):
        self._set_remembered_cookie()
        resp = self.client.post(
            LOGIN_URL,
            {"mode": "password", "remembered_admin": "1", "password": "testpass123"},
        )
        self.assertEqual(resp.status_code, 302)

    def test_remembered_password_wrong_password(self):
        self._set_remembered_cookie()
        resp = self.client.post(
            LOGIN_URL,
            {"mode": "password", "remembered_admin": "1", "password": "wrongpass"},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Invalid password.")

    def test_remembered_password_invalid_form(self):
        self._set_remembered_cookie()
        resp = self.client.post(
            LOGIN_URL,
            {"mode": "password", "remembered_admin": "1"},  # missing password
        )
        self.assertEqual(resp.status_code, 200)

    def test_remembered_password_no_member_falls_back_to_email(self):
        # No remembered cookie -> get_last_admin_login_member returns None
        resp = self.client.post(
            LOGIN_URL,
            {"mode": "password", "remembered_admin": "1", "password": "testpass123"},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Please enter your email to continue.")

    def test_remembered_password_throttled(self):
        self._set_remembered_cookie()
        with patch(
            "apps.authn.endpoints.admin_login.password.is_password_throttled", return_value=True
        ):
            resp = self.client.post(
                LOGIN_URL,
                {"mode": "password", "remembered_admin": "1", "password": "testpass123"},
            )
        self.assertEqual(resp.status_code, 429)
        self.assertContains(resp, "Too many login attempts", status_code=429)
