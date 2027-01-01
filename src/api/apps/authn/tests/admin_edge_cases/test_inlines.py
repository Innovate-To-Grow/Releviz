from __future__ import annotations

import uuid
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.admin.sites import AdminSite
from django.http import QueryDict
from django.test import TestCase

from apps.authn.models import ContactEmail, Member, RSAKeypair
from apps.authn.tests.admin_edge_cases.fixtures import _request
from apps.authn.tests.support.members import member_with_optional_contact


class InlineAndAdminLoopBranchTests(TestCase):
    def test_model_choice_field_parses_real_pk_and_normalizer_skips_other_keys(self):
        from apps.authn.admin.inlines import (
            NoneSafeModelChoiceField,
            NoneSafeUUIDInlineFormSet,
        )

        member = member_with_optional_contact()
        field = NoneSafeModelChoiceField(queryset=Member.objects.all())
        self.assertEqual(field.to_python(str(member.pk)), member)

        data = QueryDict(mutable=True)
        data.setlist("other-0-id", ["None"])
        data.setlist("contact_emails-0-email_address", ["None"])
        data.setlist("contact_emails-0-id", [str(uuid.uuid4())])
        normalized = NoneSafeUUIDInlineFormSet._normalize_none_uuid_values(data, "contact_emails")
        self.assertEqual(normalized.getlist("other-0-id"), ["None"])
        self.assertEqual(normalized.getlist("contact_emails-0-email_address"), ["None"])

    def test_inline_clean_skips_form_without_cleaned_data(self):
        from unfold.admin import TabularInline

        from apps.authn.admin.inlines import ContactEmailInline

        class FakeFormset:
            def clean(self):
                return None

        inline = ContactEmailInline(Member, AdminSite())
        request = _request(member_with_optional_contact(is_staff=True, admin_apps=["authn"]))
        with patch.object(TabularInline, "get_formset", return_value=FakeFormset):
            inline.get_formset(request)
        formset = FakeFormset()
        formset.instance = SimpleNamespace(pk=None, _state=SimpleNamespace(adding=True))
        formset.forms = [SimpleNamespace(instance=SimpleNamespace(pk=None))]
        with self.assertRaises(AttributeError):
            formset.clean()

    def test_inline_add_fields_handles_absent_fields_and_clean_accepts_non_primary(self):
        from django.forms.models import BaseInlineFormSet
        from unfold.admin import TabularInline

        from apps.authn.admin.inlines import (
            ContactEmailInline,
            NoneSafeUUIDInlineFormSet,
        )

        formset = object.__new__(NoneSafeUUIDInlineFormSet)
        formset.fk = SimpleNamespace(name="member")
        form = SimpleNamespace(fields={})
        with patch.object(BaseInlineFormSet, "add_fields", return_value=None):
            formset.add_fields(form, 0)

        member = member_with_optional_contact()
        contact = ContactEmail.objects.create(
            member=member,
            email_address="other@example.com",
            email_type="other",
        )

        class FakeFormset:
            def clean(self):
                return None

        inline = ContactEmailInline(Member, AdminSite())
        request = _request(member_with_optional_contact(is_staff=True, admin_apps=["authn"]))
        with patch.object(TabularInline, "get_formset", return_value=FakeFormset):
            formset_class = inline.get_formset(request)
        nested = FakeFormset()
        nested.instance = SimpleNamespace(pk=None, _state=SimpleNamespace(adding=True))
        nested.forms = [
            SimpleNamespace(
                instance=contact,
                cleaned_data={"DELETE": False, "email_type": "other"},
                changed_data=[],
                is_bound=True,
                data={},
                add_prefix=lambda name: name,
            )
        ]
        formset_class.clean(nested)

    def test_rsa_regenerate_skips_inactive_key(self):
        from apps.authn.admin.security import RSAKeypairAdmin

        admin_user = member_with_optional_contact(is_staff=True, is_superuser=True)
        key = RSAKeypair.objects.create(
            name="inactive",
            public_key_pem="public",
            private_key_pem="private",
            is_active=False,
        )
        model_admin = RSAKeypairAdmin(RSAKeypair, AdminSite())
        with patch.object(RSAKeypair, "rotate") as rotate:
            model_admin.regenerate_keys(_request(admin_user), RSAKeypair.objects.filter(pk=key.pk))
        rotate.assert_not_called()
