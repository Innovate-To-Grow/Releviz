import uuid

from django.contrib import messages
from django.contrib.admin import helpers
from django.core.exceptions import PermissionDenied
from django.http import HttpResponseBase, HttpResponseRedirect
from django.template.response import TemplateResponse
from django.urls import reverse

from apps.core.admin_tools.confirmation.fields import serialize_post_data
from apps.core.admin_tools.confirmation.locations import ActionLocationMixin


class ActionConfirmationMixin(ActionLocationMixin):
    def response_action(self, request, queryset, action_location=None):
        if self._should_skip_confirmation(request):
            return self._super_response_action(request, queryset, action_location)

        if "_confirmed_action" in request.POST:
            return self._super_response_action(request, queryset, action_location)

        try:
            action_index = int(request.POST.get("index", 0))
        except ValueError:
            action_index = 0

        data = request.POST.copy()
        data.pop(helpers.ACTION_CHECKBOX_NAME, None)
        data.pop("index", None)

        try:
            data.update({"action": data.getlist("action")[action_index]})
        except IndexError:
            return self._super_response_action(request, queryset, action_location)

        prefix = getattr(action_location, "value", "")
        if prefix == "CHANGE_LIST":
            prefix = ""
        action_form = self.action_form(data, auto_id=None, prefix=prefix)
        action_form.fields["action"].choices = self._get_action_choices_for_location(
            request,
            action_location,
        )

        if not action_form.is_valid():
            return self._super_response_action(request, queryset, action_location)

        action_name = action_form.cleaned_data["action"]
        select_across = action_form.cleaned_data["select_across"]

        selected = request.POST.getlist(helpers.ACTION_CHECKBOX_NAME)
        if not selected and not select_across:
            return self._super_response_action(request, queryset, action_location)

        if self._action_skips_confirmation(action_name, request, action_location):
            return self._super_response_action(request, queryset, action_location)

        actions = self._get_actions_for_location(request, action_location)
        if action_name not in actions:
            return self._super_response_action(request, queryset, action_location)

        _func, _name, description = self._action_parts(
            actions[action_name],
            action_location,
        )

        try:
            description_str = str(description) % {
                "verbose_name_plural": self.opts.verbose_name_plural
            }
        except (KeyError, TypeError, ValueError):
            description_str = str(description)

        if select_across:
            action_queryset = queryset
        else:
            action_queryset = queryset.filter(pk__in=selected)

        action_pks = [str(pk) for pk in action_queryset.values_list("pk", flat=True)]
        if not action_pks:
            return self._super_response_action(request, queryset, action_location)

        request.session[self._session_action_key()] = {
            "token": str(uuid.uuid4()),
            "action_name": action_name,
            "action_description": description_str,
            "selected_pks": selected,
            "select_across": select_across,
            "queryset_pks": action_pks,
            "item_count": len(action_pks),
            "post_data": serialize_post_data(request.POST),
            "action_location": self._serialize_action_location(action_location),
        }

        confirm_url = reverse(f"admin:{self.opts.app_label}_{self.opts.model_name}_confirm_action")
        return HttpResponseRedirect(confirm_url)

    def _action_skips_confirmation(self, action_name, request, action_location=None):
        exempt = set()
        for cls in type(self).__mro__:
            exempt.update(getattr(cls, "actions_no_confirmation", []))
        if action_name in exempt:
            return True
        actions = self._get_actions_for_location(request, action_location)
        if action_name in actions:
            func = self._action_func(actions[action_name])
            if getattr(func, "no_confirmation", False):
                return True
        return False

    def get_action_confirmation_word(self, action_name):
        return self.opts.verbose_name

    def _confirm_action_view(self, request):
        # Gate bulk-action confirmation on model access. Execution re-checks via
        # response_action and the action itself.
        if not self.has_view_permission(request):
            raise PermissionDenied(
                f"You do not have permission to view {self.opts.verbose_name_plural}."
            )
        session_key = self._session_action_key()
        pending = request.session.get(session_key)
        if not pending:
            messages.error(request, "No pending action found. Please try again.")
            return HttpResponseRedirect(self._changelist_url())

        if request.method == "POST" and request.POST.get("token") != pending.get("token"):
            return self._invalid_confirmation_token_response(request, session_key)

        confirmation_word = self.get_action_confirmation_word(pending["action_name"])

        if request.method == "POST":
            typed_word = request.POST.get("confirmation_word", "").strip()
            if typed_word.lower() != confirmation_word.lower():
                messages.error(request, f'Please type "{confirmation_word}" exactly to confirm.')
            else:
                return self._execute_confirmed_action(request, pending)

        item_count = pending.get("item_count", len(pending["selected_pks"]))

        context = {
            **self.admin_site.each_context(request),
            "title": f"Confirm Action: {pending['action_description']}",
            "action_description": pending["action_description"],
            "action_name": pending["action_name"],
            "model_name": self.opts.verbose_name,
            "model_name_plural": self.opts.verbose_name_plural,
            "item_count": item_count,
            "confirmation_word": confirmation_word,
            "token": pending["token"],
            "cancel_url": self._changelist_url(),
        }
        return TemplateResponse(request, "core/actions/confirm_action.html", context)

    def _execute_confirmed_action(self, request, pending):
        action_name = pending["action_name"]
        action_location = self._deserialize_action_location(pending.get("action_location"))
        actions = self._get_actions_for_location(request, action_location)
        if action_name not in actions:
            messages.error(request, "Action no longer available.")
            request.session.pop(self._session_action_key(), None)
            return HttpResponseRedirect(self._changelist_url())

        func = self._action_func(actions[action_name])
        queryset_pks = pending.get("queryset_pks")
        if queryset_pks is None:
            queryset_pks = pending["selected_pks"] if not pending["select_across"] else []
        queryset = self.get_queryset(request).filter(pk__in=queryset_pks)

        original_post = request.POST
        if action_name == "delete_selected":
            post = request.POST.copy()
            post["post"] = "yes"
            request.POST = post

        try:
            response = func(self, request, queryset)
        finally:
            request.POST = original_post

        request.session.pop(self._session_action_key(), None)

        if isinstance(response, HttpResponseBase):
            return response

        return HttpResponseRedirect(self._changelist_url())
