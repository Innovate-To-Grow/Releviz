from django.db import models

from apps.core.models import TimestampedModel


class EmailProviderConfig(TimestampedModel):
    """Email sender identity configuration.

    AWS IAM credentials are managed by the shared AWSCredentialConfig
    model (core). This model only holds email-specific fields: the
    verified sender address (from_email) and optional reply-to address.
    """

    name = models.CharField(max_length=120, default="Default")
    is_active = models.BooleanField(default=True)
    from_email = models.EmailField(
        verbose_name="From Email",
        help_text="Verified SES sender address (e.g. noreply@example.com).",
    )
    reply_to_email = models.EmailField(
        blank=True,
        default="",
        verbose_name="Reply-To Email",
        help_text="Optional reply-to address for outgoing emails.",
    )
    last_tested_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-is_active", "name", "-created_at"]

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if self.is_active:
            EmailProviderConfig.objects.exclude(pk=self.pk).filter(is_active=True).update(
                is_active=False
            )

    def __str__(self) -> str:
        state = "active" if self.is_active else "inactive"
        return f"{self.name} ({self.from_email}, {state})"
