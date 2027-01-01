"""
Core admin utilities and base classes.

Provides shared functionality for admin interfaces across all apps.
"""

from apps.core.admin_tools.common import (
    BaseModelAdmin,
    ReadOnlyModelAdmin,
    admin_url,
    format_duration,
    format_file_size,
    format_json,
    get_field_value,
    truncate_text,
)
from apps.core.admin_tools.mixins import (
    AppAccessPermissionMixin,
    ConfirmOnSaveMixin,
    DataExportMixin,
    ExcelExportMixin,
    TimestampedAdminMixin,
)

from .background_jobs import BackgroundJobAdmin as BackgroundJobAdmin
from .log_entry import LogEntryAdmin as LogEntryAdmin
from .maintenance import SiteMaintenanceControlAdmin as SiteMaintenanceControlAdmin
from .service_credentials import AWSCredentialConfigAdmin

__all__ = [
    # Base classes
    "BaseModelAdmin",
    "ReadOnlyModelAdmin",
    # Mixins
    "AppAccessPermissionMixin",
    "ConfirmOnSaveMixin",
    "TimestampedAdminMixin",
    "DataExportMixin",
    "ExcelExportMixin",
    "AWSCredentialConfigAdmin",
    # Utilities
    "admin_url",
    "truncate_text",
    "format_json",
    "get_field_value",
    "format_file_size",
    "format_duration",
]
