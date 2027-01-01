import logging

from django.contrib import auth
from django.contrib.auth import authenticate
from django.shortcuts import redirect

from apps.authn.endpoints.admin.login_helpers import (
    clear_admin_login_session,
    get_last_admin_login_member,
    is_password_throttled,
    render_admin_login,
    safe_admin_next,
    set_last_admin_login_cookie,
)
from apps.authn.forms.admin_login import (
    AdminPasswordForm,
    AdminRememberedPasswordForm,
)

logger = logging.getLogger(__name__)


def _password_throttled_response(request, form):
    form.add_error(None, "Too many login attempts. Please try again later.")
    response = render_admin_login(request, step="password", form=form)
    response.status_code = 429
    retry_after = int(getattr(request, "auth_rate_retry_after", 0) or 0)
    if retry_after:
        response["Retry-After"] = str(retry_after)
    return response


class PasswordLoginMixin:
    # noinspection PyMethodMayBeStatic
    def _handle_password_step(self, request):
        if request.POST.get("remembered_admin") == "1":
            return self._handle_remembered_password_step(request)

        if is_password_throttled(request):
            form = AdminPasswordForm(request.POST)
            return _password_throttled_response(request, form)

        form = AdminPasswordForm(request.POST)
        if not form.is_valid():
            return render_admin_login(request, step="password", form=form)

        member = authenticate(
            request,
            username=form.cleaned_data["email"].strip().lower(),
            password=form.cleaned_data["password"],
        )
        if member is None or not member.is_staff or not member.is_active:
            form.add_error(None, "Invalid email or password.")
            return render_admin_login(request, step="password", form=form)

        return _finish_password_login(request, member, "Admin login via password: %s")

    def _handle_remembered_password_step(self, request):
        if is_password_throttled(request):
            form = AdminRememberedPasswordForm(request.POST)
            return _password_throttled_response(request, form)

        form = AdminRememberedPasswordForm(request.POST)
        if not form.is_valid():
            return render_admin_login(request, step="password", form=form)

        member = get_last_admin_login_member(request)
        if member is None:
            return render_admin_login(
                request,
                step="password",
                form=AdminPasswordForm(),
                error="Please enter your email to continue.",
            )

        if not member.check_password(form.cleaned_data["password"]):
            form.add_error(None, "Invalid password.")
            return render_admin_login(request, step="password", form=form)

        return _finish_password_login(
            request,
            member,
            "Admin login via remembered password: %s",
        )


def _finish_password_login(request, member, log_message):
    auth.login(request, member, backend="apps.authn.security.backends.EmailAuthBackend")
    clear_admin_login_session(request)
    logger.info(log_message, member.get_primary_email())
    response = redirect(safe_admin_next(request))
    return set_last_admin_login_cookie(response, member)
