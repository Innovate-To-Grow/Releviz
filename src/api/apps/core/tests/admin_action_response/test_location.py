from enum import Enum
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.admin import helpers
from django.contrib.admin import options as admin_options
from django.http import HttpResponseRedirect
from django.test import override_settings

from apps.core.models import BackgroundJob
from apps.core.tests.admin_confirmation_views.fixtures import (
    ResponseActionBranchesCase,
    _failed_job,
)


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class LocationTests(ResponseActionBranchesCase):
    def test_confirmed_action_marker_defers_to_super(self):
        request = self._request({"_confirmed_action": "1"})
        sentinel = object()
        with patch(
            "django.contrib.admin.options.ModelAdmin.response_action",
            return_value=sentinel,
        ) as super_action:
            result = self.admin.response_action(request, BackgroundJob.objects.all())
        self.assertIs(result, sentinel)
        super_action.assert_called_once()

    def test_action_location_is_forwarded_to_django(self):
        request = self._request({})
        queryset = BackgroundJob.objects.all()
        action_location = SimpleNamespace(value="CHANGE_LIST")
        sentinel = object()
        with (
            patch.object(self.admin, "_should_skip_confirmation", return_value=True),
            patch(
                "django.contrib.admin.options.ModelAdmin.response_action",
                return_value=sentinel,
            ) as super_action,
        ):
            result = self.admin.response_action(
                request,
                queryset,
                action_location=action_location,
            )
        self.assertIs(result, sentinel)
        super_action.assert_called_once_with(
            request,
            queryset,
            action_location=action_location,
        )

    def test_django_61_action_object_shape_is_supported(self):
        func = object()
        action = SimpleNamespace(
            func=func,
            name="publish",
            description="Publish item",
            plural_description="Publish selected items",
        )

        self.assertEqual(
            self.admin._action_parts(action, SimpleNamespace(value="CHANGE_LIST")),
            (func, "publish", "Publish selected items"),
        )
        self.assertEqual(
            self.admin._action_parts(action, SimpleNamespace(value="CHANGE_FORM")),
            (func, "publish", "Publish item"),
        )

    def test_action_choices_support_change_form_location_and_bad_description(self):
        request = self._request({})
        action_location = SimpleNamespace(value="CHANGE_FORM")
        action = SimpleNamespace(
            func=object(),
            name="publish",
            description="Publish %(verbose_name)s",
            plural_description="Publish selected items",
        )
        actions = {
            "publish": action,
            "bad": (object(), "bad", "Broken %(missing)s"),
        }

        with patch.object(
            self.admin,
            "_get_actions_for_location",
            return_value=actions,
        ):
            choices = self.admin._get_action_choices_for_location(
                request,
                action_location,
            )

        self.assertEqual(choices[0], ("", "---------"))
        self.assertEqual(choices[1], ("publish", "Publish background job"))
        self.assertEqual(choices[2], ("bad", "Broken %(missing)s"))

    def test_change_list_location_uses_configured_action_choices(self):
        request = self._request({})
        expected = [("", "Select action")]
        with patch.object(
            self.admin,
            "get_action_choices",
            return_value=expected,
        ) as get_action_choices:
            choices = self.admin._get_action_choices_for_location(
                request,
                SimpleNamespace(value="CHANGE_LIST"),
            )

        self.assertEqual(choices, expected)
        get_action_choices.assert_called_once_with(request)

    def test_action_location_deserialization_handles_all_version_shapes(self):
        class FakeActionLocation(Enum):
            CHANGE_LIST = "CHANGE_LIST"

        self.assertIsNone(self.admin._deserialize_action_location(None))
        with patch.object(admin_options, "ActionLocation", None, create=True):
            self.assertIsNone(self.admin._deserialize_action_location("CHANGE_LIST"))
        with patch.object(
            admin_options,
            "ActionLocation",
            FakeActionLocation,
            create=True,
        ):
            self.assertEqual(
                self.admin._deserialize_action_location("CHANGE_LIST"),
                FakeActionLocation.CHANGE_LIST,
            )
            self.assertIsNone(self.admin._deserialize_action_location("UNKNOWN"))

    def test_explicit_change_list_location_is_stored_for_confirmation(self):
        job = _failed_job("explicit-location")
        request = self._request(
            {
                "action": ["retry_selected_jobs"],
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [str(job.pk)],
            }
        )
        actions = self.admin.get_actions(request)

        def fixed_actions(_model_admin, _request, action_location=None):
            return actions

        with patch.object(type(self.admin), "get_actions", new=fixed_actions):
            response = self.admin.response_action(
                request,
                BackgroundJob.objects.all(),
                action_location=SimpleNamespace(value="CHANGE_LIST"),
            )

        self.assertIsInstance(response, HttpResponseRedirect)
        pending = request.session[self.admin._session_action_key()]
        self.assertEqual(pending["action_location"], "CHANGE_LIST")
