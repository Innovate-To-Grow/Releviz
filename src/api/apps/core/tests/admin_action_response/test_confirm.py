from unittest.mock import patch

from django.http import HttpResponseRedirect
from django.test import RequestFactory, TestCase, override_settings

from apps.core.models import BackgroundJob
from apps.core.tests.admin_confirmation_views.fixtures import (
    _failed_job,
    _get_actions_for_location,
    _semester_admin,
    _wire_request,
)


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class ExecuteConfirmedActionTest(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.admin = _semester_admin()

    def test_action_no_longer_available(self):
        request = _wire_request(self.factory.post("/admin/"))
        pending = {
            "action_name": "vanished_action",
            "selected_pks": [],
            "select_across": False,
            "queryset_pks": [],
        }
        request.session[self.admin._session_action_key()] = pending
        response = self.admin._execute_confirmed_action(request, pending)
        self.assertIsInstance(response, HttpResponseRedirect)
        messages_list = [str(m) for m in request._messages]
        self.assertIn("Action no longer available.", messages_list)

    def test_falls_back_to_changelist_when_action_returns_none(self):
        job = _failed_job("execute")
        request = _wire_request(self.factory.post("/admin/"))
        pending = {
            "action_name": "retry_selected_jobs",
            "selected_pks": [str(job.pk)],
            "select_across": False,
            "queryset_pks": [str(job.pk)],
        }
        # retry_selected_jobs returns None -> redirect to changelist.
        response = self.admin._execute_confirmed_action(request, pending)
        self.assertIsInstance(response, HttpResponseRedirect)
        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.RETRY)

    def test_queryset_pks_none_uses_selected(self):
        job = _failed_job("selected-fallback")
        request = _wire_request(self.factory.post("/admin/"))
        pending = {
            "action_name": "retry_selected_jobs",
            "selected_pks": [str(job.pk)],
            "select_across": False,
            "queryset_pks": None,
        }
        self.admin._execute_confirmed_action(request, pending)
        job.refresh_from_db()
        self.assertEqual(job.status, BackgroundJob.Status.RETRY)

    def test_action_returning_http_response_is_passed_through(self):
        """When the action returns an HttpResponse, it is returned directly."""
        from django.http import HttpResponse

        job = _failed_job("http-response")
        request = _wire_request(self.factory.post("/admin/"))
        pending = {
            "action_name": "retry_selected_jobs",
            "selected_pks": [str(job.pk)],
            "select_across": False,
            "queryset_pks": [str(job.pk)],
        }
        custom_response = HttpResponse("custom body")
        real_get_actions = self.admin.get_actions

        def with_response_action(_model_admin, req, action_location=None):
            actions = dict(_get_actions_for_location(real_get_actions, req, action_location))
            _func, name, desc = self.admin._action_parts(
                actions["retry_selected_jobs"],
                action_location,
            )
            actions["retry_selected_jobs"] = (
                lambda admin, r, qs: custom_response,
                name,
                desc,
            )
            return actions

        with patch.object(type(self.admin), "get_actions", new=with_response_action):
            response = self.admin._execute_confirmed_action(request, pending)
        self.assertIs(response, custom_response)
