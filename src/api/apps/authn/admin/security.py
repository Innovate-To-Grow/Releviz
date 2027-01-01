"""Admin registration for RSA keys and session tokens."""

from django.contrib import admin
from django.utils.translation import gettext_lazy as _
from rest_framework_simplejwt.token_blacklist.admin import (
    BlacklistedTokenAdmin as SimpleJWTBlacklistedTokenAdmin,
)
from rest_framework_simplejwt.token_blacklist.admin import (
    OutstandingTokenAdmin as SimpleJWTOutstandingTokenAdmin,
)
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from unfold.admin import ModelAdmin

from apps.authn.models import RSAKeypair
from apps.core.admin import AppAccessPermissionMixin, BaseModelAdmin


@admin.register(RSAKeypair)
class RSAKeypairAdmin(BaseModelAdmin):
    """Admin for RSAKeypair model - security settings."""

    list_display = ("name", "key_id", "is_active", "created_at", "rotated_at")
    list_filter = ("is_active", "created_at", "rotated_at")
    search_fields = ("name", "key_id")

    # noinspection PyUnusedLocal,PyMethodMayBeStatic
    def get_readonly_fields(self, request, obj=None):
        """Keys are read-only after creation (auto-generated)."""
        if obj:  # Editing existing object
            return (
                "key_id",
                "is_active",
                "public_key_pem",
                "private_key_pem",
                "created_at",
                "rotated_at",
            )
        return ("key_id",)

    # noinspection PyUnusedLocal,PyMethodMayBeStatic
    def get_fieldsets(self, request, obj=None):
        """Show different fieldsets for add vs change."""
        if obj:  # Editing existing object - show keys as read-only
            return (
                (None, {"fields": ("name", "key_id", "is_active")}),
                (
                    _("Keys (Auto-generated, Read-only)"),
                    {
                        "fields": ("public_key_pem", "private_key_pem"),
                        "classes": ("collapse",),
                        "description": "RSA keys in PEM format. These are auto-generated and cannot be modified.",
                    },
                ),
                (
                    _("Timestamps"),
                    {"fields": ("created_at", "rotated_at"), "classes": ("collapse",)},
                ),
            )
        else:  # Adding new object - only show name and is_active
            return (
                (
                    None,
                    {
                        "fields": ("name", "is_active"),
                        "description": "RSA keys will be auto-generated when you save.",
                    },
                ),
            )

    # Actions
    actions = ["deactivate_keypairs", "regenerate_keys"]

    @admin.action(description="Deactivate selected keypairs")
    def deactivate_keypairs(self, request, queryset):
        updated = 0
        for keypair in queryset.filter(is_active=True):
            keypair.deactivate()
            updated += 1
        self.message_user(request, f"{updated} keypair(s) deactivated.")

    @admin.action(description="Regenerate keys for selected keypairs")
    def regenerate_keys(self, request, queryset):
        updated = 0
        for keypair in queryset:
            if keypair.is_active:
                keypair.rotate()
                updated += 1
        self.message_user(request, f"{updated} keypair(s) regenerated.")


admin.site.unregister(OutstandingToken)
admin.site.unregister(BlacklistedToken)


@admin.register(OutstandingToken)
class OutstandingTokenAdmin(SimpleJWTOutstandingTokenAdmin, AppAccessPermissionMixin, ModelAdmin):
    # Keep Simple JWT's read-only overrides ahead of the administrator permission
    # defaults, including its GET/HEAD-only change permission.
    pass


@admin.register(BlacklistedToken)
class BlacklistedTokenAdmin(SimpleJWTBlacklistedTokenAdmin, AppAccessPermissionMixin, ModelAdmin):
    pass
