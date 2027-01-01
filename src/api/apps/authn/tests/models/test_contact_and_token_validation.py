from __future__ import annotations

from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone

from apps.authn.models import ContactEmail, ImpersonationToken, RSAKeypair
from apps.authn.tests.support.members import member_with_optional_contact


class ModelBranchTests(TestCase):
    def test_contact_clean_distinguishes_duplicate_owner_and_other_owner(self):
        owner = member_with_optional_contact()
        other = member_with_optional_contact()
        ContactEmail.objects.create(
            member=owner, email_address="duplicate@example.com", email_type="primary"
        )
        same_owner = ContactEmail(
            member=owner,
            email_address=" duplicate@example.com ",
            email_type="secondary",
        )
        with self.assertRaisesMessage(ValidationError, "already has this email"):
            same_owner.clean()

        other_owner = ContactEmail(
            member=other,
            email_address="duplicate@example.com",
            email_type="secondary",
        )
        with self.assertRaisesMessage(ValidationError, "another member"):
            other_owner.clean()

    def test_contact_clean_empty_address_existing_primary_and_str_flags(self):
        member = member_with_optional_contact()
        blank = ContactEmail(member=member, email_address="", email_type="other")
        blank.clean()

        primary = ContactEmail.objects.create(
            member=member,
            email_address="primary@example.com",
            email_type="primary",
            subscribe=False,
            verified=False,
        )
        primary.email_address = "primary@example.com"
        primary.clean()
        duplicate_primary = ContactEmail(
            member=member,
            email_address="another@example.com",
            email_type="primary",
        )
        with self.assertRaisesMessage(ValidationError, "already has a primary"):
            duplicate_primary.clean()
        self.assertNotIn("Subscribed", str(primary))
        self.assertNotIn("Verified", str(primary))

        no_pk_primary = ContactEmail(
            member=member,
            email_address="no-pk@example.com",
            email_type="primary",
        )
        no_pk_primary.pk = None
        with self.assertRaisesMessage(ValidationError, "already has a primary"):
            no_pk_primary.clean()

    def test_prefetched_contacts_without_primary_return_none(self):
        member = member_with_optional_contact()
        other = ContactEmail.objects.create(
            member=member,
            email_address="other@example.com",
            email_type="other",
        )
        member._prefetched_objects_cache = {"contact_emails": [other]}
        self.assertIsNone(member._primary_contact_from_prefetch())

    def test_impersonation_validity_short_circuits_used_and_expired_tokens(self):
        creator = member_with_optional_contact()
        target = member_with_optional_contact()
        used = ImpersonationToken(
            member=target,
            created_by=creator,
            token="used",
            is_used=True,
            expires_at=timezone.now() + timezone.timedelta(minutes=1),
        )
        expired = ImpersonationToken(
            member=target,
            created_by=creator,
            token="expired",
            expires_at=timezone.now() - timezone.timedelta(minutes=1),
        )
        self.assertFalse(used.is_valid)
        self.assertFalse(expired.is_valid)

    def test_inactive_rsa_key_cannot_rotate_and_partial_keys_are_regenerated(self):
        inactive = RSAKeypair.objects.create(
            name="inactive-model",
            public_key_pem="public",
            private_key_pem="private",
            is_active=False,
        )
        with self.assertRaisesMessage(ValueError, "Only an active"):
            inactive.rotate()

        active = RSAKeypair.objects.create(
            name="partial-model",
            public_key_pem="public",
            private_key_pem="private",
            is_active=True,
        )
        with patch.object(
            RSAKeypair, "generate_keypair", return_value=("new-public", "new-private")
        ):
            replacement = active.rotate(public_key_pem="provided", private_key_pem=None)
        self.assertEqual(replacement.public_key_pem, "new-public")

        second = RSAKeypair.objects.create(
            name="provided-model",
            public_key_pem="old-public",
            private_key_pem="old-private",
            is_active=True,
        )
        provided = second.rotate(
            public_key_pem="provided-public",
            private_key_pem="provided-private",
        )
        self.assertEqual(provided.public_key_pem, "provided-public")
