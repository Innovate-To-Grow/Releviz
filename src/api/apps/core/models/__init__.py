"""Shared core models."""

from .background_job import BackgroundJob
from .base import ProjectControlModel, TimeStampedModel
from .delivery_rate_limit import DeliveryRateLimit
from .maintenance import SiteMaintenanceControl
from .managers import ProjectControlManager, ProjectControlQuerySet
from .mixins import ActiveModel, AuthoredModel, OrderedModel
from .service_credentials import AWSCredentialConfig

# Backward-compatible alias: the class was renamed from TimestampedModel → TimeStampedModel
TimestampedModel = TimeStampedModel

__all__ = [
    "AWSCredentialConfig",
    "ActiveModel",
    "AuthoredModel",
    "BackgroundJob",
    "DeliveryRateLimit",
    "OrderedModel",
    "ProjectControlManager",
    "ProjectControlModel",
    "ProjectControlQuerySet",
    "SiteMaintenanceControl",
    "TimeStampedModel",
    "TimestampedModel",  # backward-compatible alias
]
