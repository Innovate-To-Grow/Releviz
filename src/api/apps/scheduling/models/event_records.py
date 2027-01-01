"""Records of event duplication and deletion."""

from django.conf import settings
from django.db import models

from apps.core.models import TimestampedModel

from .events import Event


class EventDuplicationRequest(TimestampedModel):
    """Idempotency record for event duplication requests."""

    source_event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="duplication_requests",
    )
    duplicate_event = models.ForeignKey(
        Event,
        on_delete=models.SET_NULL,
        null=True,
        related_name="source_duplication_requests",
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="event_duplication_requests",
    )
    idempotency_key = models.UUIDField()
    request_fingerprint = models.CharField(max_length=64)
    source_version = models.PositiveBigIntegerField()

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["source_event", "idempotency_key"],
                name="one_event_duplication_per_key",
            ),
            models.CheckConstraint(
                condition=models.Q(source_version__gte=1),
                name="event_duplication_source_version_positive",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.source_event.code} / {self.idempotency_key}"


class EventDeletionRecord(TimestampedModel):
    """Tombstone record kept after an event is deleted."""

    event_id = models.UUIDField(unique=True)
    code = models.CharField(max_length=16, unique=True)
    organizer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="event_deletion_records",
    )
    idempotency_key = models.UUIDField()
    request_fingerprint = models.CharField(max_length=64)
    deleted_version = models.PositiveBigIntegerField()

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["organizer", "idempotency_key"],
                name="one_event_deletion_per_member_key",
            ),
            models.CheckConstraint(
                condition=models.Q(deleted_version__gte=1),
                name="event_deletion_version_positive",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.code} deleted at version {self.deleted_version}"
