from django.contrib import messages
from django.core.cache import cache
from django.http import HttpResponseRedirect
from django.urls import path, reverse

from apps.core.admin_tools.confirmation.actions import ActionConfirmationMixin
from apps.core.admin_tools.confirmation.changes import ConfirmedChangeMixin
from apps.core.admin_tools.confirmation.fields import compute_add_diff, compute_change_diff
from apps.core.admin_tools.confirmation.forms import FormConfirmationMixin

SESSION_KEY_PREFIX = "_admin_pending_change"
SESSION_ACTION_KEY_PREFIX = "_admin_pending_action"


class ConfirmOnSaveMixin(FormConfirmationMixin, ConfirmedChangeMixin, ActionConfirmationMixin):
    """Validate proposed changes before replaying the confirmed request in Django admin."""

    require_confirmation = True
    actions_no_confirmation = []

    def _session_key(self):
        return f"{SESSION_KEY_PREFIX}_{self.opts.app_label}_{self.opts.model_name}"

    def _session_action_key(self):
        return f"{SESSION_ACTION_KEY_PREFIX}_{self.opts.app_label}_{self.opts.model_name}"

    def _changelist_url(self):
        return reverse(f"admin:{self.opts.app_label}_{self.opts.model_name}_changelist")

    def _invalid_confirmation_token_response(self, request, session_key):
        messages.error(request, "Invalid confirmation token. Please start over.")
        self._discard_pending_confirmation(request, session_key)
        return HttpResponseRedirect(self._changelist_url())

    @staticmethod
    def _discard_pending_confirmation(request, session_key):
        """Remove pending confirmation state and any uploads it owns."""
        pending = request.session.pop(session_key, None)
        if not isinstance(pending, dict):
            return
        file_keys = pending.get("file_keys", {})
        if not isinstance(file_keys, dict):
            return
        for cache_key in file_keys.values():
            cache.delete(cache_key)

    def get_confirmation_word(self, obj=None):
        return self.opts.verbose_name

    def get_confirmation_diff(self, request, obj, form, formsets, action_type):
        """Return the serializable diff shown before saving an admin form.

        Subclasses may use the already-validated inline ``formsets`` to add
        related-object details. The default intentionally preserves the
        existing main-form-only confirmation output.
        """
        if action_type == "add":
            return compute_add_diff(form)
        return compute_change_diff(self.model, obj.pk, form)

    def get_urls(self):
        custom = [
            path(
                "confirm-change/",
                self.admin_site.admin_view(self._confirm_change_view),
                name=f"{self.opts.app_label}_{self.opts.model_name}_confirm_change",
            ),
            path(
                "confirm-action/",
                self.admin_site.admin_view(self._confirm_action_view),
                name=f"{self.opts.app_label}_{self.opts.model_name}_confirm_action",
            ),
        ]
        return custom + super().get_urls()

    def _should_skip_confirmation(self, request):
        if not self.require_confirmation:
            return True
        from django.conf import settings
        from django.contrib.admin.options import IS_POPUP_VAR

        if not getattr(settings, "ADMIN_REQUIRE_CONFIRMATION", True):
            return True
        if IS_POPUP_VAR in request.POST or IS_POPUP_VAR in request.GET:
            return True
        if request.POST.get("_autosave"):
            return True
        return False
