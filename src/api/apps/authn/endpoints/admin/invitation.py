"""
View for accepting admin invitations (plain Django, not DRF).
"""

from django.contrib import admin
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import render
from django.views import View

from apps.authn.endpoints.admin.membership import InvitationMembershipMixin, _get_member_model
from apps.authn.forms.invitation import AcceptInvitationForm
from apps.authn.security import consume_request_rate_limit


def _get_unfold_context(request):
    """Get Unfold theme context (colors, border_radius, theme) from the admin site."""
    site = admin.site
    if hasattr(site, "each_context"):
        ctx = site.each_context(request)
        return {k: ctx[k] for k in ("colors", "border_radius", "theme") if k in ctx}
    return {}


class AcceptInvitationView(InvitationMembershipMixin, View):
    """Standalone Django view for accepting admin invitations."""

    def get(self, request, token):
        invitation = self._get_invitation(token)
        if invitation is None:
            return render(
                request, "authn/invitation/invalid.html", _get_unfold_context(request), status=400
            )

        existing = self._get_verified_member(invitation)
        if existing:
            return render(
                request,
                "authn/invitation/already_registered.html",
                {
                    "email": invitation.email,
                    "invitation": invitation,
                    "accepted": False,
                    **_get_unfold_context(request),
                },
            )

        form = AcceptInvitationForm(initial={"email": invitation.email})
        return render(
            request,
            "authn/invitation/accept.html",
            {"form": form, "invitation": invitation, **_get_unfold_context(request)},
        )

    def post(self, request, token):
        decision = consume_request_rate_limit(
            "admin_invitation_accept",
            request,
            identity=token,
        )
        if not decision.allowed:
            response = HttpResponse(
                "Too many attempts. Please try again later.", status=429, content_type="text/plain"
            )
            response["Retry-After"] = str(decision.retry_after)
            return response

        invitation = self._get_invitation(token)
        if invitation is None:
            return render(
                request, "authn/invitation/invalid.html", _get_unfold_context(request), status=400
            )

        existing = self._get_verified_member(invitation)
        if existing:
            with transaction.atomic():
                locked_invitation = self._get_invitation(token, for_update=True)
                if locked_invitation is None:
                    return render(
                        request,
                        "authn/invitation/invalid.html",
                        _get_unfold_context(request),
                        status=400,
                    )
                locked_member = self._get_verified_member(locked_invitation, for_update=True)
                if locked_member is None:
                    return render(
                        request,
                        "authn/invitation/invalid.html",
                        _get_unfold_context(request),
                        status=400,
                    )
                self._upgrade_member(locked_member, locked_invitation)
            return render(
                request,
                "authn/invitation/already_registered.html",
                {
                    "email": locked_invitation.email,
                    "accepted": True,
                    **_get_unfold_context(request),
                },
            )

        form = AcceptInvitationForm(request.POST, initial={"email": invitation.email})
        if not form.is_valid():
            return render(
                request,
                "authn/invitation/accept.html",
                {"form": form, "invitation": invitation, **_get_unfold_context(request)},
            )

        with transaction.atomic():
            invitation = self._get_invitation(token, for_update=True)
            if invitation is None:
                return render(
                    request,
                    "authn/invitation/invalid.html",
                    _get_unfold_context(request),
                    status=400,
                )
            # A verified account may have claimed this address after the form
            # was rendered. Serialize that race into an upgrade, not a second
            # staff account.
            existing = self._get_verified_member(invitation, for_update=True)
            if existing is not None:
                self._upgrade_member(existing, invitation)
                return render(
                    request,
                    "authn/invitation/already_registered.html",
                    {
                        "email": invitation.email,
                        "accepted": True,
                        **_get_unfold_context(request),
                    },
                )
            # noinspection PyPep8Naming
            MemberModel = _get_member_model()
            member = MemberModel(
                first_name=form.cleaned_data["first_name"],
                last_name=form.cleaned_data["last_name"],
                is_staff=True,
                is_active=True,
            )
            password = form.cleaned_data["password1"]
            validate_password(password, user=member)
            member.set_password(password)
            member.save()

            resolved_member = self._attach_invitation_email(member, invitation)
            if resolved_member.pk != member.pk:
                member.delete()
                self._upgrade_member(resolved_member, invitation)
                return render(
                    request,
                    "authn/invitation/already_registered.html",
                    {
                        "email": invitation.email,
                        "accepted": True,
                        **_get_unfold_context(request),
                    },
                )

            invitation.mark_accepted(member)

        return render(
            request,
            "authn/invitation/success.html",
            {"member": member, **_get_unfold_context(request)},
        )
