"""Edge-case coverage for public email-code views and helpers."""

from django.core.cache import cache
from rest_framework.test import APITestCase

from apps.authn.models import ContactEmail, EmailAuthChallenge, Member

PURPOSE_LOGIN = EmailAuthChallenge.Purpose.LOGIN


PURPOSE_REGISTER = EmailAuthChallenge.Purpose.REGISTER


class PublicEmailCodeViewEdgeCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.active = Member.objects.create_user(password="StrongPass123!", is_active=True)
        ContactEmail.objects.create(
            member=self.active,
            email_address="active@example.com",
            email_type="primary",
            verified=True,
        )
        self.inactive = Member.objects.create_user(password="StrongPass123!", is_active=False)
        ContactEmail.objects.create(
            member=self.inactive,
            email_address="inactive@example.com",
            email_type="primary",
            verified=True,
        )
