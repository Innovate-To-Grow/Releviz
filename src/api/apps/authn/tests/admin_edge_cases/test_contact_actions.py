from __future__ import annotations

import uuid
from unittest.mock import MagicMock, patch

from apps.authn.models import ContactEmail
from apps.authn.tests.admin_edge_cases.fixtures import ContactEmailAdminBranchCase, _request


class ContactActionsTests(ContactEmailAdminBranchCase):
    def test_readonly_and_delete_permissions_for_non_primary_or_no_object(self):
        request = _request(self.admin_user)
        secondary = ContactEmail.objects.create(
            member=self.member,
            email_address="secondary@example.com",
            email_type="secondary",
        )
        self.assertNotIn("member", self.model_admin.get_readonly_fields(request, None))
        self.assertNotIn("member", self.model_admin.get_readonly_fields(request, secondary))
        self.assertTrue(self.model_admin.has_delete_permission(request, secondary))

        primary = ContactEmail.objects.create(
            member=self.member,
            email_address="primary@example.com",
            email_type="primary",
        )
        from apps.core.admin import BaseModelAdmin

        with patch.object(BaseModelAdmin, "get_readonly_fields", return_value=["member"]):
            readonly = self.model_admin.get_readonly_fields(request, primary)
        self.assertEqual(readonly.count("member"), 1)
        self.assertIn("email_address", readonly)

    def test_save_model_handles_add_missing_row_unowned_and_regular_update(self):
        request = _request(self.admin_user, method="post")
        added = ContactEmail(
            member=self.member,
            email_address="added@example.com",
            email_type="secondary",
        )
        self.model_admin.save_model(request, added, form=None, change=False)
        self.assertTrue(ContactEmail.objects.filter(pk=added.pk).exists())

        missing = ContactEmail(
            pk=uuid.uuid4(),
            member=self.member,
            email_address="missing@example.com",
            email_type="secondary",
        )
        self.model_admin.save_model(request, missing, form=None, change=True)
        self.assertTrue(ContactEmail.objects.filter(pk=missing.pk).exists())

        unowned = ContactEmail.objects.create(
            member=None,
            email_address="unowned@example.com",
            email_type="other",
            subscribe=True,
        )
        unowned.subscribe = False
        self.model_admin.save_model(request, unowned, form=None, change=True)
        unowned.refresh_from_db()
        self.assertFalse(unowned.subscribe)

        regular = ContactEmail.objects.create(
            member=self.member,
            email_address="regular@example.com",
            email_type="other",
            subscribe=True,
        )
        regular.subscribe = False
        self.model_admin.save_model(request, regular, form=None, change=True)
        regular.refresh_from_db()
        self.assertFalse(regular.subscribe)

    def test_delete_model_handles_missing_and_unowned_non_primary(self):
        request = _request(self.admin_user)
        missing = ContactEmail(pk=uuid.uuid4(), email_address="missing@example.com")
        self.model_admin.delete_model(request, missing)

        unowned = ContactEmail.objects.create(
            member=None, email_address="unowned@example.com", email_type="other"
        )
        self.model_admin.delete_model(request, unowned)
        self.assertFalse(ContactEmail.objects.filter(pk=unowned.pk).exists())

    def test_delete_queryset_handles_empty_and_non_primary_rows(self):
        request = _request(self.admin_user)
        self.model_admin.delete_queryset(request, ContactEmail.objects.none())

        owned = ContactEmail.objects.create(
            member=self.member, email_address="owned@example.com", email_type="other"
        )
        unowned = ContactEmail.objects.create(
            member=None, email_address="unowned@example.com", email_type="other"
        )
        self.model_admin.delete_queryset(
            request, ContactEmail.objects.filter(pk__in=[owned.pk, unowned.pk])
        )
        self.assertFalse(ContactEmail.objects.filter(pk__in=[owned.pk, unowned.pk]).exists())

    def test_make_primary_handles_missing_owner_and_service_error(self):
        request = _request(self.admin_user)
        fake_queryset = MagicMock()
        fake_queryset.count.return_value = 1
        fake_queryset.select_related.return_value.first.return_value = None
        self.model_admin.make_primary(request, fake_queryset)

        unowned = ContactEmail.objects.create(
            member=None, email_address="unowned@example.com", email_type="other"
        )
        self.model_admin.make_primary(request, ContactEmail.objects.filter(pk=unowned.pk))

        unverified = ContactEmail.objects.create(
            member=self.member,
            email_address="unverified@example.com",
            email_type="secondary",
            verified=False,
        )
        self.model_admin.make_primary(request, ContactEmail.objects.filter(pk=unverified.pk))
        messages = [str(message) for message in request._messages]
        self.assertTrue(any("must belong to a member" in message for message in messages))
        self.assertTrue(any("Verify this email" in message for message in messages))
