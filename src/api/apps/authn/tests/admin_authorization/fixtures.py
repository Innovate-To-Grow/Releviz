"""Every admin can use JWT admin pages while outstanding tokens stay read-only."""

from datetime import timedelta

from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import RequestFactory, TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from apps.authn.models import Member


class TokenAdminCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.allowed = Member.objects.create_user(
            password="StrongPass123!",
            first_name="Token",
            last_name="Admin",
            is_staff=True,
            admin_apps=[],
        )
        cls.denied = Member.objects.create_user(
            password="StrongPass123!",
            first_name="Other",
            last_name="Member",
            is_staff=False,
            admin_apps=["token_blacklist"],
        )
        # Neither legacy model permissions nor app grants confer the admin role.
        cls.denied.user_permissions.set(
            Permission.objects.filter(content_type__app_label="token_blacklist")
        )
        cls.superuser = Member.objects.create_superuser(
            password="StrongPass123!", first_name="Super", last_name="User"
        )
        cls.legacy_admin = Member.objects.create_user(
            password="StrongPass123!", is_staff=True, admin_apps=["authn"]
        )
        cls.inactive_admin = Member.objects.create_user(
            password="StrongPass123!", is_staff=True, is_active=False
        )
        now = timezone.now()
        cls.token = OutstandingToken.objects.create(
            user=cls.allowed,
            jti="test-outstanding-token",
            token="original-token-value",
            created_at=now,
            expires_at=now + timedelta(days=1),
        )
        cls.blacklisted = BlacklistedToken.objects.create(token=cls.token)

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.factory = RequestFactory()

    def _url(self, model, action, obj=None):
        return reverse(
            f"admin:token_blacklist_{model._meta.model_name}_{action}",
            args=[obj.pk] if obj is not None else None,
        )

    def _request(self, user, method="get"):
        request = getattr(self.factory, method)("/admin/")
        request.user = user
        return request
