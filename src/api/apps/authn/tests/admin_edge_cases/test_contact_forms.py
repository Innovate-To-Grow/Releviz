from __future__ import annotations

import uuid
from types import SimpleNamespace

from django.test import SimpleTestCase

from apps.authn.models import ContactEmail
from apps.authn.tests.admin_edge_cases.fixtures import ContactEmailAdminBranchCase


class ContactAdminPureBranchTests(SimpleTestCase):
    def test_primary_identity_change_checks_each_identity_component(self):
        from apps.authn.forms.contact_email import _primary_identity_changed

        current = SimpleNamespace(member_id=1, email_address="a@example.com", email_type="primary")
        self.assertFalse(_primary_identity_changed(current, current))
        self.assertTrue(
            _primary_identity_changed(
                current,
                SimpleNamespace(
                    member_id=2, email_address=current.email_address, email_type=current.email_type
                ),
            )
        )
        self.assertTrue(
            _primary_identity_changed(
                current,
                SimpleNamespace(
                    member_id=1, email_address="b@example.com", email_type=current.email_type
                ),
            )
        )
        self.assertTrue(
            _primary_identity_changed(
                current,
                SimpleNamespace(
                    member_id=1, email_address=current.email_address, email_type="secondary"
                ),
            )
        )


class ContactFormsTests(ContactEmailAdminBranchCase):
    def test_admin_form_accepts_new_or_missing_instance_and_rejects_direct_promotion(self):
        from apps.authn.forms.contact_email import ContactEmailAdminForm

        new_form = ContactEmailAdminForm(
            data={
                "member": str(self.member.pk),
                "email_address": "new@example.com",
                "email_type": "secondary",
                "verified": "",
                "subscribe": "on",
            }
        )
        self.assertTrue(new_form.is_valid(), new_form.errors)

        missing = ContactEmail(
            pk=uuid.uuid4(),
            member=self.member,
            email_address="missing@example.com",
            email_type="secondary",
        )
        missing_form = ContactEmailAdminForm(
            data={
                "member": str(self.member.pk),
                "email_address": "missing@example.com",
                "email_type": "secondary",
                "verified": "",
                "subscribe": "on",
            },
            instance=missing,
        )
        self.assertTrue(missing_form.is_valid(), missing_form.errors)

        secondary = ContactEmail.objects.create(
            member=self.member,
            email_address="secondary@example.com",
            email_type="secondary",
            verified=True,
        )
        promotion = ContactEmailAdminForm(
            data={
                "member": str(self.member.pk),
                "email_address": secondary.email_address,
                "email_type": "primary",
                "verified": "on",
                "subscribe": "on",
            },
            instance=secondary,
        )
        self.assertFalse(promotion.is_valid())
        self.assertIn("cannot be assigned directly", str(promotion.non_field_errors()))

        unchanged = ContactEmailAdminForm(
            data={
                "member": str(self.member.pk),
                "email_address": secondary.email_address,
                "email_type": "secondary",
                "verified": "on",
                "subscribe": "on",
            },
            instance=secondary,
        )
        self.assertTrue(unchanged.is_valid(), unchanged.errors)

        unsaved = ContactEmailAdminForm(
            data={
                "member": str(self.member.pk),
                "email_address": "unsaved@example.com",
                "email_type": "secondary",
                "verified": "",
                "subscribe": "on",
            }
        )
        unsaved.instance.pk = None
        self.assertTrue(unsaved.is_valid(), unsaved.errors)
