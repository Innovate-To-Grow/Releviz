from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from django import forms
from django.test import RequestFactory, TestCase

from apps.authn.models import Member


class AdminFormsAndHelpersBranchTests(TestCase):
    def test_member_creation_init_tolerates_parent_without_usable_password(self):
        from apps.authn.forms.member import MemberCreationForm, UserCreationForm

        def fake_parent_init(form, *_args, **_kwargs):
            form.fields = {"password1": forms.CharField(), "password2": forms.CharField()}

        with patch.object(UserCreationForm, "__init__", new=fake_parent_init):
            form = MemberCreationForm()
        self.assertNotIn("usable_password", form.fields)

    def test_import_form_clean_handles_no_file(self):
        from apps.authn.forms.member import MemberImportForm

        form = MemberImportForm()
        form.cleaned_data = {}
        self.assertIsNone(form.clean_excel_file())

    def test_normalize_inline_values_exercises_skip_and_immutable_paths(self):
        from apps.authn.admin.member_actions import normalize_inline_uuid_none_values

        get_request = RequestFactory().get("/")
        normalize_inline_uuid_none_values(get_request)

        class Data:
            def __init__(self):
                self.values = {
                    "unrelated-0-id": ["None"],
                    "contact_emails-0-email": ["None"],
                    "contact_emails-0-id": ["already-valid"],
                }

            def lists(self):
                return self.values.items()

            def setlist(self, key, values):
                self.values[key] = values

        request = SimpleNamespace(method="POST", POST=Data())
        normalize_inline_uuid_none_values(request)
        self.assertEqual(request.POST.values["contact_emails-0-id"], ["already-valid"])

    def test_import_view_invalid_form_and_unsuccessful_result_do_not_message(self):
        from apps.authn.admin import member_actions as helpers

        class FakeAdmin:
            model = Member
            admin_site = SimpleNamespace(each_context=lambda _request: {})

            def has_view_permission(self, request, obj=None):
                return True

            def message_user(self, request, message, level=None):
                raise AssertionError("no message expected")

        request = RequestFactory().post("/", {})
        with (
            patch.object(helpers, "MemberImportForm") as form_class,
            patch.object(helpers, "render", return_value="rendered"),
            patch.object(helpers, "build_import_context", return_value={}),
        ):
            form_class.return_value.is_valid.return_value = False
            self.assertEqual(helpers.import_excel_view(FakeAdmin(), request), "rendered")

        failed = SimpleNamespace(success=False)
        with (
            patch.object(helpers, "MemberImportForm") as form_class,
            patch.object(helpers, "render", return_value="rendered"),
            patch.object(helpers, "build_import_context", return_value={}),
            patch(
                "apps.authn.services.member_import.import_members_from_excel",
                return_value=failed,
            ),
        ):
            form = form_class.return_value
            form.is_valid.return_value = True
            form.cleaned_data = {
                "excel_file": object(),
                "set_password": "password",
                "update_existing": False,
            }
            self.assertEqual(helpers.import_excel_view(FakeAdmin(), request), "rendered")
