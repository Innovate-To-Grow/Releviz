import uuid
from unittest.mock import patch

from django.contrib.messages.storage.fallback import FallbackStorage
from django.core.exceptions import PermissionDenied
from django.test import override_settings

from apps.authn.admin.member import MemberAdmin
from apps.authn.models import ContactEmail, Member
from apps.authn.tests.admin_actions.fixtures import _AdminTestBase, _request


class MemberAdminActionTests(_AdminTestBase):
    def setUp(self):
        super().setUp()
        self.model_admin = MemberAdmin(Member, self.site)
        self.m1 = Member.objects.create_user(
            password="t", first_name="Mem", last_name="One", is_active=False
        )
        ContactEmail.objects.create(
            member=self.m1, email_address="m1@example.com", email_type="primary"
        )

    def test_get_primary_email_display(self):
        self.assertEqual(self.model_admin.get_primary_email_display(self.m1), "m1@example.com")

    def test_get_primary_email_display_dash_when_missing(self):
        bare = Member.objects.create_user(password="t", first_name="No", last_name="Email")
        self.assertEqual(self.model_admin.get_primary_email_display(bare), "-")

    def test_get_full_name_display(self):
        self.assertEqual(self.model_admin.get_full_name_display(self.m1), "Mem One")

    def test_activate_members_action(self):
        request = _request(self.rf, self.admin_user)
        self.model_admin.activate_members(request, Member.objects.filter(pk=self.m1.pk))
        self.m1.refresh_from_db()
        self.assertTrue(self.m1.is_active)
        self.assertIn("1 member(s) activated.", self._messages(request))

    def test_deactivate_members_action(self):
        self.m1.is_active = True
        self.m1.save(update_fields=["is_active"])
        request = _request(self.rf, self.admin_user)
        self.model_admin.deactivate_members(request, Member.objects.filter(pk=self.m1.pk))
        self.m1.refresh_from_db()
        self.assertFalse(self.m1.is_active)
        self.assertIn("1 member(s) deactivated.", self._messages(request))

    def test_export_members_to_excel_action(self):
        request = _request(self.rf, self.admin_user)
        response = self.model_admin.export_members_to_excel(request, Member.objects.all())
        self.assertEqual(response.status_code, 200)
        self.assertIn("spreadsheetml.sheet", response["Content-Type"])
        self.assertIn("attachment;", response["Content-Disposition"])

    def test_export_members_to_vcard_action(self):
        request = _request(self.rf, self.admin_user)
        response = self.model_admin.export_members_to_vcard(request, Member.objects.all())
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response["Content-Type"].startswith("text/vcard"))

    def test_ensure_new_member_uuid_assigns_when_blank(self):
        obj = Member(first_name="X", last_name="Y")
        obj.id = "None"
        MemberAdmin._ensure_new_member_uuid(obj, change=False)
        self.assertIsInstance(obj.id, uuid.UUID)

    def test_ensure_new_member_uuid_skips_on_change(self):
        existing = self.m1.id
        MemberAdmin._ensure_new_member_uuid(self.m1, change=True)
        self.assertEqual(self.m1.id, existing)

    @override_settings(FRONTEND_URL="https://frontend.example.com")
    def test_impersonate_view_redirects_with_token(self):
        request = _request(
            self.rf, self.admin_user, path=f"/admin/authn/member/{self.m1.pk}/impersonate/"
        )
        response = self.model_admin.impersonate_view(request, str(self.m1.pk))
        self.assertEqual(response.status_code, 302)
        self.assertIn("https://frontend.example.com/impersonate-login#token=", response.url)

    def test_export_excel_view(self):
        request = _request(self.rf, self.admin_user)
        response = self.model_admin.export_excel_view(request)
        self.assertEqual(response.status_code, 200)

    def test_download_template_view_success(self):
        request = _request(self.rf, self.admin_user)
        response = self.model_admin.download_template_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertIn("member_import_template.xlsx", response["Content-Disposition"])

    def test_download_template_view_import_error(self):
        request = _request(self.rf, self.admin_user)
        with patch(
            "apps.authn.services.member_import.generate_template_excel",
            side_effect=ImportError("openpyxl missing"),
        ):
            response = self.model_admin.download_template_view(request)
        self.assertEqual(response.status_code, 302)
        self.assertTrue(any("openpyxl missing" in m for m in self._messages(request)))

    def test_import_excel_view_get_renders_form(self):
        request = _request(self.rf, self.admin_user, path="/admin/authn/member/import-excel/")
        response = self.model_admin.import_excel_view(request)
        self.assertEqual(response.status_code, 200)

    def test_import_excel_view_post_imports_members(self):
        from io import BytesIO

        from django.core.files.uploadedfile import SimpleUploadedFile
        from openpyxl import Workbook

        workbook = Workbook()
        worksheet = workbook.active
        worksheet.append(["Primary Email", "First Name", "Last Name", "Organization"])
        worksheet.append(["imported@example.com", "Imp", "Orted", "Acme"])
        payload = BytesIO()
        workbook.save(payload)
        payload.seek(0)

        upload = SimpleUploadedFile(
            "members.xlsx",
            payload.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        request = self.rf.post("/admin/authn/member/import-excel/", {"excel_file": upload})
        request.user = self.admin_user
        request.session = {}
        from django.contrib.messages.storage.fallback import FallbackStorage

        request._messages = FallbackStorage(request)

        response = self.model_admin.import_excel_view(request)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(ContactEmail.objects.filter(email_address="imported@example.com").exists())
        self.assertTrue(any("Import complete" in str(m) for m in request._messages))

    def test_import_excel_view_update_existing_requires_change_permission(self):
        from io import BytesIO

        from django.core.files.uploadedfile import SimpleUploadedFile
        from openpyxl import Workbook

        workbook = Workbook()
        worksheet = workbook.active
        worksheet.append(["Primary Email", "First Name", "Last Name", "Organization"])
        worksheet.append(["imported@example.com", "Imp", "Orted", "Acme"])
        payload = BytesIO()
        workbook.save(payload)
        payload.seek(0)

        upload = SimpleUploadedFile(
            "members.xlsx",
            payload.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        request = self.rf.post(
            "/admin/authn/member/import-excel/", {"excel_file": upload, "update_existing": "on"}
        )
        request.user = self.admin_user
        request.session = {}
        request._messages = FallbackStorage(request)

        with patch.object(self.model_admin, "has_change_permission", return_value=False):
            with self.assertRaises(PermissionDenied):
                self.model_admin.import_excel_view(request)
