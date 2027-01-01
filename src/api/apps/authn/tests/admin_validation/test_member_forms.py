"""Member form validation and image uploads."""

from __future__ import annotations

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase

from apps.authn.models import Member


class Base64ImageWidgetTests(SimpleTestCase):
    def _widget(self):
        from apps.authn.forms.widgets import Base64ImageWidget

        return Base64ImageWidget()

    def test_value_from_datadict_clear_checkbox_returns_empty(self):
        """Clear checkbox checked, no upload -> returns empty string."""
        widget = self._widget()
        name = "profile_image"
        clear_name = widget.clear_checkbox_name(name)
        result = widget.value_from_datadict({clear_name: "on"}, {}, name)
        self.assertEqual(result, "")

    def test_render_shows_preview_for_existing_base64(self):
        """Long base64 value renders an <img> preview."""
        widget = self._widget()
        value = "data:image/png;base64," + ("A" * 60)
        html = widget.render("profile_image", value)
        self.assertIn("<img", html)
        self.assertIn(value, html)
        self.assertIn("Current image", html)

    def test_render_prepends_data_uri_for_bare_base64(self):
        """Value without data: prefix gets a data:image/png prefix."""
        widget = self._widget()
        value = "B" * 60  # >50 chars, no "data:" prefix
        html = widget.render("profile_image", value)
        self.assertIn(f"data:image/png;base64,{value}", html)


class MemberCreationFormPasswordIncompleteTests(TestCase):
    def test_only_one_password_field_set_is_invalid(self):
        """One field filled, the other blank -> password_incomplete error."""
        from django.forms.utils import ErrorDict

        from apps.authn.forms.member import MemberCreationForm

        form = MemberCreationForm(
            {
                "first_name": "Half",
                "last_name": "Password",
                "password1": "OnlyOnePass123!",
                "password2": "",
                "is_active": "on",
            }
        )
        form.cleaned_data = {"password1": "OnlyOnePass123!", "password2": ""}
        form._errors = ErrorDict()
        form.validate_passwords()
        self.assertIn("password2", form._errors)
        self.assertEqual(form._errors["password2"].data[0].code, "password_incomplete")
        self.assertNotIn("set_usable_password", form.cleaned_data)


class MemberChangeFormClearImageTests(TestCase):
    def test_clear_checkbox_clears_image(self):
        """Clear checkbox in submitted data clears the stored image."""
        from apps.authn.forms.member import MemberChangeForm

        member = Member.objects.create_user(
            first_name="Avatar",
            last_name="User",
            password="StrongPass123!",
            profile_image="data:image/png;base64,old-image",
        )
        clear_name = (
            MemberChangeForm().fields["profile_image"].widget.clear_checkbox_name("profile_image")
        )
        data = {
            "password": member.password,
            "first_name": member.first_name,
            "middle_name": "",
            "last_name": member.last_name,
            "access_level": member.access_level,
            "profile_image": "",
            clear_name: "on",
            "is_active": "on",
            "is_staff": "",
            "is_superuser": "",
            "groups": [],
            "user_permissions": [],
            "last_login": "",
            "date_joined": member.date_joined.isoformat(),
        }
        form = MemberChangeForm(data=data, files={}, instance=member)
        self.assertTrue(form.is_valid(), form.errors)
        saved = form.save()
        self.assertEqual(saved.profile_image, "")


class MemberImportFormValidationTests(SimpleTestCase):
    def test_wrong_extension_rejected(self):
        """Non-xlsx/xls extension raises a validation error."""
        from apps.authn.forms.member import MemberImportForm

        upload = SimpleUploadedFile("members.txt", b"data", content_type="text/plain")
        form = MemberImportForm(data={}, files={"excel_file": upload})
        self.assertFalse(form.is_valid())
        self.assertIn("excel_file", form.errors)
        self.assertIn(".xlsx or .xls", str(form.errors["excel_file"]))

    def test_oversized_file_rejected(self):
        """File larger than 5MB raises a validation error."""
        from apps.authn.forms.member import MemberImportForm

        big = SimpleUploadedFile(
            "members.xlsx",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        form = MemberImportForm(data={}, files={"excel_file": big})
        self.assertFalse(form.is_valid())
        self.assertIn("excel_file", form.errors)
        self.assertIn("cannot exceed 5MB", str(form.errors["excel_file"]))
