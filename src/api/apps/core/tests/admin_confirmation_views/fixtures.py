"""Direct unit tests for ConfirmOnSaveMixin internal branches.

These exercise code paths that are awkward to hit through the full admin HTTP
flow: the autosave/popup skips, file-upload caching + restore, and the many
short-circuit branches inside ``response_action`` / ``_execute_confirmed_action``.
"""

from unittest.mock import MagicMock

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.messages.storage.fallback import FallbackStorage
from django.contrib.sessions.backends.db import SessionStore
from django.http import QueryDict
from django.test import RequestFactory, TestCase

from apps.core.models import AWSCredentialConfig, BackgroundJob
from apps.core.services.background_jobs import enqueue_job

User = get_user_model()


def _wire_request(request):
    request.session = SessionStore()
    request._messages = FallbackStorage(request)
    request.user = MagicMock(is_superuser=True, is_active=True, is_staff=True)
    return request


def _host_admin():
    return admin.site._registry[AWSCredentialConfig]


def _semester_admin():
    return admin.site._registry[BackgroundJob]


def _asset_admin():
    return admin.site._registry[AWSCredentialConfig]


def _failed_job(key="job"):
    job, _created = enqueue_job(kind="test.echo", dedupe_key=key, payload={})
    BackgroundJob.objects.filter(pk=job.pk).update(status=BackgroundJob.Status.FAILED)
    job.refresh_from_db()
    return job


def _get_actions_for_location(get_actions, request, action_location):
    if action_location is None:
        return get_actions(request)
    return get_actions(request, action_location=action_location)


class ResponseActionBranchesCase(TestCase):
    """Cover the short-circuit branches inside response_action."""

    def setUp(self):
        self.factory = RequestFactory()
        self.admin = _semester_admin()

    def _request(self, data):
        qd = QueryDict(mutable=True)
        for key, value in data.items():
            if isinstance(value, list):
                qd.setlist(key, value)
            else:
                qd[key] = value
        request = self.factory.post("/admin/", data=qd)
        return _wire_request(request)
