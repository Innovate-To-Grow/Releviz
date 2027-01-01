from unittest.mock import patch

from django.contrib.admin import helpers
from django.http import HttpResponseRedirect
from django.test import override_settings

from apps.core.models import BackgroundJob
from apps.core.tests.admin_confirmation_views.fixtures import (
    ResponseActionBranchesCase,
    _failed_job,
    _get_actions_for_location,
)


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class DescriptionTests(ResponseActionBranchesCase):
    def test_description_format_error_falls_back_to_plain(self):
        """A description with an unmappable %-placeholder uses the raw description."""
        job = _failed_job("bad-description")
        request = self._request(
            {
                "action": ["retry_selected_jobs"],
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [str(job.pk)],
            }
        )
        real_get_actions = self.admin.get_actions

        # Django's get_action_choices formats with the full model_format_dict
        # (which includes verbose_name); the mixin only supplies
        # verbose_name_plural, so this key raises a KeyError there and falls
        # back to the raw description string.
        bad_desc = "Publish %(verbose_name)s now"

        def bad_description(_model_admin, req, action_location=None):
            actions = dict(_get_actions_for_location(real_get_actions, req, action_location))
            func, name, _desc = self.admin._action_parts(
                actions["retry_selected_jobs"],
                action_location,
            )
            actions["retry_selected_jobs"] = (func, name, bad_desc)
            return actions

        with patch.object(type(self.admin), "get_actions", new=bad_description):
            response = self.admin.response_action(request, BackgroundJob.objects.all())
        self.assertIsInstance(response, HttpResponseRedirect)
        pending = request.session[self.admin._session_action_key()]
        # KeyError on the format -> stored description is the raw string.
        self.assertEqual(pending["action_description"], bad_desc)

    def test_action_with_no_confirmation_attr_skips(self):
        job = _failed_job("no-confirmation-attribute")
        request = self._request(
            {
                "action": ["retry_selected_jobs"],
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [str(job.pk)],
            }
        )
        sentinel = object()
        # Patch the action func to carry no_confirmation = True so it skips.
        actions = dict(self.admin.get_actions(request))
        func = self.admin._action_func(actions["retry_selected_jobs"])
        with (
            patch.object(func, "no_confirmation", True, create=True),
            patch(
                "django.contrib.admin.options.ModelAdmin.response_action",
                return_value=sentinel,
            ) as super_action,
        ):
            result = self.admin.response_action(request, BackgroundJob.objects.all())
        self.assertIs(result, sentinel)
        super_action.assert_called_once()
