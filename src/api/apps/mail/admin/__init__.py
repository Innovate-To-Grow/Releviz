"""Register provider settings before delivery logs and jobs in Django admin."""

from .configuration import EmailProviderConfigAdmin
from .delivery import (
    EmailDeliveryJobAdmin,
    EmailDeliveryRequestAdmin,
    EmailMessageLogAdmin,
)
from .forms import EmailProviderConfigForm, TestEmailForm

__all__ = [
    "EmailDeliveryJobAdmin",
    "EmailDeliveryRequestAdmin",
    "EmailMessageLogAdmin",
    "EmailProviderConfigAdmin",
    "EmailProviderConfigForm",
    "TestEmailForm",
]
