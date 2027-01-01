"""Contact type and profile image validation."""

from __future__ import annotations

from django.test import SimpleTestCase, TestCase
from rest_framework import serializers

from apps.authn.models import ContactEmail, Member


class ContactEmailSerializerValidateMethodTests(SimpleTestCase):
    def test_create_validate_email_type_rejects_primary(self):
        """Validate_email_type('primary') raises in create serializer."""
        from apps.authn.serializers.contacts.emails import ContactEmailCreateSerializer

        with self.assertRaises(serializers.ValidationError):
            ContactEmailCreateSerializer().validate_email_type("primary")

    def test_update_validate_email_type_rejects_primary(self):
        """Validate_email_type('primary') raises in update serializer."""
        from apps.authn.serializers.contacts.emails import ContactEmailUpdateSerializer

        with self.assertRaises(serializers.ValidationError):
            ContactEmailUpdateSerializer().validate_email_type("primary")


class ProfileSerializerImageErrorTests(TestCase):
    def test_profile_image_attribute_error_yields_none(self):
        """Profile_image without .startswith -> None (AttributeError path)."""
        from apps.authn.serializers.account.profile import ProfileSerializer

        member = Member.objects.create_user(
            first_name="Img", last_name="Err", password="StrongPass123!"
        )
        ContactEmail.objects.create(
            member=member, email_address="img@example.com", email_type="primary", verified=True
        )
        member.profile_image = 12345  # int -> .startswith raises AttributeError

        data = ProfileSerializer().to_representation(member)
        self.assertIsNone(data["profile_image"])
