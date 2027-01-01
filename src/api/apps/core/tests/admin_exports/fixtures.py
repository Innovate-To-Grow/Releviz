"""Tests for core admin mixins against the current application models."""

import io

from django.contrib.admin.sites import AdminSite
from django.forms import Media
from django.test import RequestFactory, TestCase
from openpyxl import load_workbook

from apps.core.admin_tools.mixins import DataExportMixin, TimestampedAdminMixin
from apps.core.tests.support.members import make_member
from apps.mail.models import EmailMessageLog
from apps.scheduling.models import Event

XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _make_log(**kwargs):
    defaults = {
        "message_type": EmailMessageLog.MessageType.TEST,
        "recipient": "recipient@example.com",
        "subject": "Test message",
        "status": EmailMessageLog.Status.FAILED,
    }
    defaults.update(kwargs)
    return EmailMessageLog.objects.create(**defaults)


def _make_event(code="EXPORT1"):
    return Event.objects.create(
        organizer=make_member(email=f"{code.lower()}@example.com"),
        code=code,
        name="Export event",
        days=[1, 3, 5],
    )


class _MockSuperAdmin:
    """Minimal stand-in for ModelAdmin methods called by the mixins."""

    model = EmailMessageLog
    admin_site = AdminSite()

    @property
    def media(self):
        return Media()

    def get_queryset(self, request):
        return EmailMessageLog.objects.all()

    def get_list_display(self, request):
        return ["__str__"]

    def get_list_filter(self, request):
        return []

    def get_readonly_fields(self, request, obj=None):
        return []

    def get_actions(self, request, action_location=None):
        return {}

    def get_action(self, action, action_location=None):
        func = getattr(type(self), action)
        return func, action, getattr(func, "short_description", action)

    def save_model(self, request, obj, form, change):
        obj.save()


class _TimestampAdmin(TimestampedAdminMixin, _MockSuperAdmin):
    pass


class _DataExportAdmin(DataExportMixin, _MockSuperAdmin):
    pass


class _DataExportCustomAdmin(DataExportMixin, _MockSuperAdmin):
    export_fields = ["subject", "message_type", "created_at"]
    export_filename = "custom_email_logs"


def _load_xlsx(response_content):
    return load_workbook(io.BytesIO(response_content))


def _make_post_request(factory, data=None):
    request = factory.post("/admin/", data=data or {})
    request.META["SERVER_NAME"] = "testserver"
    return request


def _confirmed_post(factory, extra=None):
    data = {"action": "export_data", "export_confirm": "1", "export_format": "xlsx"}
    if extra:
        data.update(extra)
    return _make_post_request(factory, data)


class DataExportMixinCase(TestCase):
    def setUp(self):
        self.admin = _DataExportAdmin()
        self.factory = RequestFactory()
        self.request = self.factory.get("/admin/")
