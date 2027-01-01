from django.contrib import messages
from django.core.cache import cache
from django.core.exceptions import PermissionDenied
from django.core.files.uploadedfile import SimpleUploadedFile
from django.http import HttpResponseRedirect
from django.template.response import TemplateResponse
from django.urls import reverse

from apps.core.admin_tools.confirmation.fields import deserialize_post_data


class ConfirmedChangeMixin:
    def _confirm_change_view(self, request):
        # Re-check model access before showing the confirmation and its data diff.
        # Execution also checks the underlying change/delete permissions.
        if not self.has_view_permission(request):
            raise PermissionDenied(
                f"You do not have permission to view {self.opts.verbose_name_plural}."
            )
        session_key = self._session_key()
        pending = request.session.get(session_key)
        if not pending:
            messages.error(request, "No pending change found. Please try again.")
            return HttpResponseRedirect(self._changelist_url())

        if request.method == "POST" and request.POST.get("token") != pending.get("token"):
            return self._invalid_confirmation_token_response(request, session_key)

        confirmation_word = self.get_confirmation_word()

        if request.method == "POST":
            typed_word = request.POST.get("confirmation_word", "").strip()
            if typed_word.lower() != confirmation_word.lower():
                messages.error(
                    request,
                    f'Please type "{confirmation_word}" exactly to confirm.',
                )
            else:
                if pending["action"] == "delete":
                    return self._do_confirmed_delete(request, pending)
                return self._do_confirmed_save(request, pending)

        action_label = {
            "add": "Adding",
            "change": "Changing",
            "delete": "Deleting",
        }.get(pending["action"], "Modifying")

        context = {
            **self.admin_site.each_context(request),
            "title": f"Confirm {action_label} {self.opts.verbose_name}",
            "action_label": action_label,
            "action_type": pending["action"],
            "model_name": self.opts.verbose_name,
            "object_repr": pending["object_repr"],
            "diff": pending["diff"],
            "confirmation_word": confirmation_word,
            "token": pending["token"],
            "cancel_url": self._get_cancel_url(pending),
        }
        return TemplateResponse(request, "core/actions/confirm_change.html", context)

    def _get_cancel_url(self, pending):
        if pending["action"] == "delete" or pending["action"] == "change":
            object_id = pending["object_id"]
            return reverse(
                f"admin:{self.opts.app_label}_{self.opts.model_name}_change",
                args=[object_id],
            )
        return self._changelist_url()

    def _do_confirmed_save(self, request, pending):
        from django.utils.datastructures import MultiValueDict

        post_data = deserialize_post_data(pending["post_data"])
        post_data["_confirmed_save"] = ["1"]

        original_post = request.POST
        original_files = request._files if hasattr(request, "_files") else request.FILES
        request.POST = post_data

        files = MultiValueDict()
        for field_name, cache_key in pending.get("file_keys", {}).items():
            file_data = cache.get(cache_key)
            if file_data:
                files[field_name] = SimpleUploadedFile(
                    name=file_data["name"],
                    content=file_data["content"],
                    content_type=file_data["content_type"],
                )
                cache.delete(cache_key)
        request._files = files

        try:
            response = super().changeform_view(
                request,
                pending["object_id"],
                pending["form_url"],
                None,
            )
        finally:
            request.POST = original_post
            request._files = original_files

        if isinstance(response, HttpResponseRedirect):
            request.session.pop(self._session_key(), None)
        return response

    def _do_confirmed_delete(self, request, pending):
        post_data = deserialize_post_data(pending["post_data"])
        post_data["_confirmed_delete"] = ["1"]

        original_post = request.POST
        request.POST = post_data

        try:
            response = super().delete_view(request, pending["object_id"], None)
        finally:
            request.POST = original_post

        if isinstance(response, HttpResponseRedirect):
            request.session.pop(self._session_key(), None)
        return response

    def _execute_confirmed_save(self, request, object_id, form_url, extra_context):
        post = request.POST.copy()
        del post["_confirmed_save"]
        request.POST = post
        return super().changeform_view(request, object_id, form_url, extra_context)

    def _execute_confirmed_delete(self, request, object_id, extra_context):
        post = request.POST.copy()
        del post["_confirmed_delete"]
        request.POST = post
        return super().delete_view(request, object_id, extra_context)
