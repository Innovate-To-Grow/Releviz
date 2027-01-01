from rest_framework.test import APITestCase

from apps.authn.models import ContactEmail, Member


class ContactEmailCrudCase(APITestCase):
    # noinspection PyPep8Naming,PyAttributeOutsideInit
    def setUp(self):
        self.member = Member.objects.create_user(
            password="StrongPass123!",
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.member,
            email_address="primary@example.com",
            email_type="primary",
            verified=True,
        )
        self.other_member = Member.objects.create_user(
            password="StrongPass123!",
            is_active=True,
        )
        ContactEmail.objects.create(
            member=self.other_member,
            email_address="other@example.com",
            email_type="primary",
            verified=True,
        )
        self.client.force_authenticate(user=self.member)
