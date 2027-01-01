from django.contrib import admin
from django.urls import path

from .member_actions import (
    activate_members,
    deactivate_members,
    download_template_view,
    export_excel_view,
    export_members_response,
    export_members_vcard_response,
    get_full_name_display,
    get_primary_email_display,
    import_excel_view,
)


class MemberToolsMixin:
    @admin.display(description="Primary Email")
    def get_primary_email_display(self, obj):
        return get_primary_email_display(obj)

    @admin.display(description="Full Name")
    def get_full_name_display(self, obj):
        return get_full_name_display(obj)

    @admin.action(description="Activate selected members")
    def activate_members(self, request, queryset):
        activate_members(self, request, queryset)

    @admin.action(description="Deactivate selected members")
    def deactivate_members(self, request, queryset):
        deactivate_members(self, request, queryset)

    @admin.action(description="Export selected members to Excel")
    def export_members_to_excel(self, request, queryset):
        return export_members_response(queryset)

    @admin.action(description="Export selected members as vCard (.vcf)")
    def export_members_to_vcard(self, request, queryset):
        return export_members_vcard_response(queryset)

    def get_urls(self):
        custom_urls = [
            path(
                "import-excel/",
                self.admin_site.admin_view(self.import_excel_view),
                name="authn_member_import_excel",
            ),
            path(
                "import-template/",
                self.admin_site.admin_view(self.download_template_view),
                name="authn_member_import_template",
            ),
            path(
                "export-excel/",
                self.admin_site.admin_view(self.export_excel_view),
                name="authn_member_export_excel",
            ),
            path(
                "<path:object_id>/impersonate/",
                self.admin_site.admin_view(self.impersonate_view),
                name="authn_member_impersonate",
            ),
        ]
        return custom_urls + super().get_urls()

    def import_excel_view(self, request):
        return import_excel_view(self, request)

    def download_template_view(self, request):
        return download_template_view(self, request)

    def export_excel_view(self, request):
        return export_excel_view(self, request)
