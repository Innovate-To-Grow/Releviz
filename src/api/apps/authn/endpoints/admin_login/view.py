from django.shortcuts import redirect
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.cache import never_cache

from apps.authn.endpoints.admin.login_helpers import (
    clear_admin_login_session,
    get_admin_login_state,
    render_admin_login,
    safe_admin_next,
)
from apps.authn.endpoints.admin_login.email_code import EmailCodeLoginMixin
from apps.authn.endpoints.admin_login.password import PasswordLoginMixin
from apps.authn.forms.admin_login import (
    AdminCodeForm,
    AdminEmailForm,
    AdminPasswordForm,
)


@method_decorator(never_cache, name="dispatch")
class AdminLoginView(PasswordLoginMixin, EmailCodeLoginMixin, View):
    """Admin login: email code flow OR password flow."""

    # noinspection PyMethodMayBeStatic
    def get(self, request):
        if request.user.is_authenticated and request.user.is_staff:
            return redirect(safe_admin_next(request))

        if request.GET.get("mode") == "password":
            clear_admin_login_session(request)
            return render_admin_login(
                request,
                step="password",
                form=AdminPasswordForm(),
            )

        if request.GET.get("step") == "email":
            clear_admin_login_session(request)

        step, email, _ = get_admin_login_state(request)
        if step == "code":
            return render_admin_login(
                request,
                step="code",
                email=email,
                form=AdminCodeForm(),
            )
        return render_admin_login(
            request,
            step="email",
            form=AdminEmailForm(),
        )

    def post(self, request):
        if request.user.is_authenticated and request.user.is_staff:
            return redirect(safe_admin_next(request))

        if request.POST.get("action") == "remembered_code":
            return self._handle_remembered_code_step(request)
        if request.POST.get("mode") == "password":
            return self._handle_password_step(request)

        step, _, _ = get_admin_login_state(request)
        if step == "code":
            return self._handle_code_step(request)
        return self._handle_email_step(request)
