import uuid
from urllib.parse import unquote

from django.contrib.admin.exceptions import DisallowedModelAdminToField
from django.contrib.admin.options import TO_FIELD_VAR
from django.core.cache import cache
from django.core.exceptions import PermissionDenied
from django.forms.formsets import all_valid
from django.http import HttpResponseRedirect
from django.urls import reverse

from apps.core.admin_tools.confirmation.fields import compute_delete_diff, serialize_post_data

CACHE_FILE_PREFIX = "admin_confirm_file_"
CACHE_FILE_TTL = 600


class FormConfirmationMixin:
    def changeform_view(self, request, object_id=None, form_url="", extra_context=None):
        if request.method != "POST" or self._should_skip_confirmation(request):
            return super().changeform_view(request, object_id, form_url, extra_context)

        if "_confirmed_save" in request.POST:
            return self._execute_confirmed_save(request, object_id, form_url, extra_context)

        # A new submission supersedes any abandoned confirmation for this
        # model. Clear it before validation so an invalid replacement cannot
        # leave an older payload available at the confirmation URL.
        self._discard_pending_confirmation(request, self._session_key())

        to_field = request.POST.get(TO_FIELD_VAR, request.GET.get(TO_FIELD_VAR))
        if to_field and not self.to_field_allowed(request, to_field):
            raise DisallowedModelAdminToField(f"The field {to_field} cannot be referenced.")

        if "_saveasnew" in request.POST:
            object_id = None

        add = object_id is None
        if add:
            if not self.has_add_permission(request):
                raise PermissionDenied
            obj = None
        else:
            obj = self.get_object(request, unquote(object_id), to_field)
            if not self.has_change_permission(request, obj):
                raise PermissionDenied
            if obj is None:
                return super().changeform_view(request, object_id, form_url, extra_context)

        ModelForm = self.get_form(request, obj, change=not add)
        form = ModelForm(request.POST, request.FILES, instance=obj)
        formsets, _inline_instances = self._create_formsets(
            request,
            form.instance,
            change=not add,
        )

        form_valid = form.is_valid()
        formsets_valid = all_valid(formsets)
        if not form_valid or not formsets_valid:
            return super().changeform_view(request, object_id, form_url, extra_context)

        if add:
            action_type = "add"
            object_repr = str(form.cleaned_data.get("name", "") or self.opts.verbose_name)
        else:
            action_type = "change"
            object_repr = str(obj)

        diff = self.get_confirmation_diff(request, obj, form, formsets, action_type)

        if not diff and action_type == "change":
            return super().changeform_view(request, object_id, form_url, extra_context)

        token = str(uuid.uuid4())
        file_keys = {}
        for field_name, uploaded_file in request.FILES.items():
            cache_key = f"{CACHE_FILE_PREFIX}{token}_{field_name}"
            cache.set(
                cache_key,
                {
                    "name": uploaded_file.name,
                    "content": uploaded_file.read(),
                    "content_type": uploaded_file.content_type,
                },
                CACHE_FILE_TTL,
            )
            file_keys[field_name] = cache_key

        request.session[self._session_key()] = {
            "token": token,
            "action": action_type,
            "object_id": object_id,
            "object_repr": object_repr,
            "form_url": form_url,
            "post_data": serialize_post_data(request.POST),
            "file_keys": file_keys,
            "diff": diff,
        }

        confirm_url = reverse(f"admin:{self.opts.app_label}_{self.opts.model_name}_confirm_change")
        return HttpResponseRedirect(confirm_url)

    def delete_view(self, request, object_id, extra_context=None):
        if request.method != "POST" or self._should_skip_confirmation(request):
            return super().delete_view(request, object_id, extra_context)

        if "_confirmed_delete" in request.POST:
            return self._execute_confirmed_delete(request, object_id, extra_context)

        self._discard_pending_confirmation(request, self._session_key())

        obj = self.get_object(request, unquote(object_id))
        if obj is None:
            return super().delete_view(request, object_id, extra_context)

        diff = compute_delete_diff(obj)
        token = str(uuid.uuid4())

        request.session[self._session_key()] = {
            "token": token,
            "action": "delete",
            "object_id": object_id,
            "object_repr": str(obj),
            "form_url": "",
            "post_data": serialize_post_data(request.POST),
            "file_keys": {},
            "diff": diff,
        }

        confirm_url = reverse(f"admin:{self.opts.app_label}_{self.opts.model_name}_confirm_change")
        return HttpResponseRedirect(confirm_url)
