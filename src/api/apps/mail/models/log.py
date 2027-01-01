from django.db import models

from apps.core.models import TimestampedModel


class EmailMessageLog(TimestampedModel):
    class MessageType(models.TextChoices):
        VERIFICATION = "verification", "Verification"
        WELCOME = "welcome", "Welcome"
        LOGIN_ALERT = "login_alert", "Login Alert"
        INVITATION = "invitation", "Invitation"
        REMINDER = "reminder", "Reminder"
        FINAL_CONFIRMATION = "final_confirmation", "Final Confirmation"
        FINAL_CANCELLATION = "final_cancellation", "Final Cancellation"
        TEST = "test", "Test"

    class Status(models.TextChoices):
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"

    message_type = models.CharField(max_length=32, choices=MessageType.choices)
    recipient = models.EmailField()
    subject = models.CharField(max_length=255)
    status = models.CharField(max_length=16, choices=Status.choices)
    provider_message_id = models.CharField(max_length=255, blank=True, default="")
    error = models.TextField(blank=True, default="")
    event = models.ForeignKey(
        "scheduling.Event",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="email_logs",
    )
    invitation = models.ForeignKey(
        "scheduling.EventInvitation",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="email_logs",
    )
    delivery_job = models.ForeignKey(
        "mail.EmailDeliveryJob",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="message_logs",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["message_type", "status"]),
            models.Index(fields=["recipient"]),
            models.Index(fields=["created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.message_type} to {self.recipient} [{self.status}]"
