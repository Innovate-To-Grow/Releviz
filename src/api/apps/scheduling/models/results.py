"""Schedule edits, invalidations, and aggregate result snapshots."""

from django.conf import settings
from django.db import models

from apps.core.models import TimestampedModel

from .events import Event
from .participants import Participant


class ScheduleEditRecord(TimestampedModel):
    """Audit trail for availability edits."""

    class Source(models.TextChoices):
        SELF = "self", "Participant"
        ORGANIZER = "organizer", "Organizer"
        IMPORT = "import", "Import"
        SYSTEM = "system", "System"

    class Action(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMIT = "submit", "Submit"
        WITHDRAW = "withdraw", "Withdraw"

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="schedule_edit_records",
    )
    participant = models.ForeignKey(
        Participant,
        on_delete=models.CASCADE,
        related_name="schedule_edit_records",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="schedule_edit_records",
    )
    # Keep the immutable identity even when taking a Member foreign-key lock
    # would invert the temporary-account upgrade lock order. Temporary users
    # therefore record this identifier without populating ``actor``.
    actor_identifier = models.UUIDField(null=True, blank=True)
    source = models.CharField(max_length=16, choices=Source.choices)
    action = models.CharField(max_length=16, choices=Action.choices)
    participant_version = models.PositiveBigIntegerField()

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(participant_version__gte=1),
                name="schedule_edit_participant_version_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["event", "created_at"]),
            models.Index(fields=["participant", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.event.code} / {self.participant_id} / {self.action}"


class EventResultInvalidation(TimestampedModel):
    """Durable, low-contention signal from a response write to the result worker."""

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="result_invalidations",
    )
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(
                fields=["event", "processed_at", "created_at"],
                name="result_inval_event_pending_idx",
            )
        ]

    def __str__(self) -> str:
        state = "processed" if self.processed_at else "pending"
        return f"{self.event.code} result invalidation [{state}]"


class EventResultSnapshot(TimestampedModel):
    """Cached aggregation payload for an event's results."""

    class Status(models.TextChoices):
        REFRESHING = "refreshing", "Refreshing"
        FRESH = "fresh", "Fresh"
        FAILED = "failed", "Failed"

    event = models.OneToOneField(
        Event,
        on_delete=models.CASCADE,
        related_name="result_snapshot",
    )
    requested_revision = models.PositiveBigIntegerField(default=1)
    computed_revision = models.PositiveBigIntegerField(default=0)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.REFRESHING,
    )
    payload = models.JSONField(default=dict)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True, default="")
    locked_at = models.DateTimeField(null=True, blank=True)
    lock_token = models.UUIDField(null=True, blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(requested_revision__gte=0),
                name="result_snapshot_requested_revision_nonnegative",
            ),
            models.CheckConstraint(
                condition=models.Q(computed_revision__gte=0),
                name="result_snapshot_computed_revision_nonnegative",
            ),
        ]
        indexes = [
            models.Index(fields=["status", "updated_at"]),
            models.Index(fields=["locked_at"]),
        ]

    def __str__(self) -> str:
        return (
            f"{self.event.code} results {self.computed_revision}/"
            f"{self.requested_revision} [{self.status}]"
        )
