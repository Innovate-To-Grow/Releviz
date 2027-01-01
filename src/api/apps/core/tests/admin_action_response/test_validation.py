from unittest.mock import patch

from django.contrib.admin import helpers
from django.test import override_settings

from apps.core.models import BackgroundJob
from apps.core.tests.admin_confirmation_views.fixtures import (
    ResponseActionBranchesCase,
    _failed_job,
    _get_actions_for_location,
)


@override_settings(ADMIN_REQUIRE_CONFIRMATION=True)
class ValidationTests(ResponseActionBranchesCase):
    def test_non_integer_index_defaults_and_defers(self):
        # Bad index -> action_index 0, but no "action" list -> IndexError -> super().
        request = self._request({"index": "notanint"})
        sentinel = object()
        with patch(
            "django.contrib.admin.options.ModelAdmin.response_action",
            return_value=sentinel,
        ) as super_action:
            result = self.admin.response_action(request, BackgroundJob.objects.all())
        self.assertIs(result, sentinel)
        super_action.assert_called_once()

    def test_invalid_action_form_defers(self):
        request = self._request(
            {
                "action": ["not_a_real_action"],
                "index": "0",
                helpers.ACTION_CHECKBOX_NAME: ["x"],
            }
        )
        sentinel = object()
        with patch(
            "django.contrib.admin.options.ModelAdmin.response_action",
            return_value=sentinel,
        ) as super_action:
            result = self.admin.response_action(request, BackgroundJob.objects.all())
        self.assertIs(result, sentinel)
        super_action.assert_called_once()

    def test_no_selection_no_select_across_defers(self):
        request = self._request(
            {
                "action": ["retry_selected_jobs"],
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [],
            }
        )
        sentinel = object()
        with patch(
            "django.contrib.admin.options.ModelAdmin.response_action",
            return_value=sentinel,
        ) as super_action:
            result = self.admin.response_action(request, BackgroundJob.objects.all())
        self.assertIs(result, sentinel)
        super_action.assert_called_once()

    def test_no_matching_pks_defers(self):
        # A valid selection that filters to zero rows -> super() at the action_pks guard.
        request = self._request(
            {
                "action": ["retry_selected_jobs"],
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: ["00000000-0000-0000-0000-000000000000"],
            }
        )
        sentinel = object()
        with patch(
            "django.contrib.admin.options.ModelAdmin.response_action",
            return_value=sentinel,
        ) as super_action:
            result = self.admin.response_action(request, BackgroundJob.objects.none())
        self.assertIs(result, sentinel)
        super_action.assert_called_once()

    def test_action_removed_after_validation_defers(self):
        """If the action vanishes from get_actions after form validation, defer to super."""
        job = _failed_job("removed-action")
        request = self._request(
            {
                "action": ["retry_selected_jobs"],
                "index": "0",
                "select_across": "0",
                helpers.ACTION_CHECKBOX_NAME: [str(job.pk)],
            }
        )
        sentinel = object()
        real_get_actions = self.admin.get_actions
        calls = {"n": 0}

        def shrinking_get_actions(_model_admin, req, action_location=None):
            calls["n"] += 1
            # First calls (form choices, skip check) keep the action; the membership
            # guard at line ~324 sees it gone.
            actions = dict(_get_actions_for_location(real_get_actions, req, action_location))
            if calls["n"] >= 3:
                actions.pop("retry_selected_jobs", None)
            return actions

        with (
            patch.object(type(self.admin), "get_actions", new=shrinking_get_actions),
            patch(
                "django.contrib.admin.options.ModelAdmin.response_action",
                return_value=sentinel,
            ) as super_action,
        ):
            result = self.admin.response_action(request, BackgroundJob.objects.all())
        self.assertIs(result, sentinel)
        super_action.assert_called_once()
