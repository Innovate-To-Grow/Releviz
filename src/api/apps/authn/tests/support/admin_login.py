from django.test import TestCase

from apps.authn.models import ContactEmail, Member


class AdminLoginViewCase(TestCase):
    # noinspection PyPep8Naming
    def setUp(self):
        self.staff = Member.objects.create_user(
            password="testpass123",
            is_staff=True,
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.staff,
            email_address="admin@example.com",
            email_type="primary",
            verified=True,
        )
        self.non_staff = Member.objects.create_user(
            password="testpass123",
            is_staff=False,
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.non_staff,
            email_address="regular@example.com",
            email_type="primary",
            verified=True,
        )
