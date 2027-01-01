from django.db import transaction
from django.utils import timezone

from apps.scheduling.models import RosterImportBatch
from apps.scheduling.services.roster.errors import RosterImportError


def require_preview(batch: RosterImportBatch) -> None:
    if batch.status != RosterImportBatch.Status.PREVIEW:
        raise RosterImportError(
            f"This import is {batch.status} and can no longer be changed.",
            status_code=409,
        )
    if batch.expires_at <= timezone.now():
        scrub_batch(batch, RosterImportBatch.Status.EXPIRED)
        raise RosterImportError("This import preview has expired.", status_code=410)


def scrub_batch(batch: RosterImportBatch, status: str, *, summary=None) -> None:
    batch.rows.all().delete()
    batch.status = status
    batch.worksheets = []
    batch.selected_worksheet = ""
    batch.column_mapping = {}
    batch.defaults = {}
    batch.summary = summary or {}
    batch.failure_reason = ""
    batch.save(
        update_fields=[
            "status",
            "worksheets",
            "selected_worksheet",
            "column_mapping",
            "defaults",
            "summary",
            "failure_reason",
            "updated_at",
        ]
    )


def expire_roster_import_preview(batch: RosterImportBatch) -> bool:
    """Expire one requested preview without sweeping unrelated organizers' data."""

    with transaction.atomic():
        batch = RosterImportBatch.objects.select_for_update().get(pk=batch.pk)
        if batch.status == RosterImportBatch.Status.EXPIRED:
            return True
        if batch.status == RosterImportBatch.Status.PREVIEW and batch.expires_at <= timezone.now():
            scrub_batch(batch, RosterImportBatch.Status.EXPIRED)
            return True
    return False


def expire_stale_roster_imports(*, limit: int | None = None) -> int:
    stale_query = (
        RosterImportBatch.objects.filter(
            status=RosterImportBatch.Status.PREVIEW,
            expires_at__lte=timezone.now(),
        )
        .order_by("expires_at")
        .values_list("pk", flat=True)
    )
    stale = list(stale_query[:limit] if limit is not None else stale_query)
    for batch_id in stale:
        with transaction.atomic():
            batch = RosterImportBatch.objects.select_for_update().filter(pk=batch_id).first()
            if (
                batch is not None
                and batch.status == RosterImportBatch.Status.PREVIEW
                and batch.expires_at <= timezone.now()
            ):
                scrub_batch(batch, RosterImportBatch.Status.EXPIRED)
    return len(stale)


def cancel_roster_import(batch: RosterImportBatch) -> RosterImportBatch:
    with transaction.atomic():
        batch = RosterImportBatch.objects.select_for_update().get(pk=batch.pk)
        if batch.status == RosterImportBatch.Status.COMMITTED:
            raise RosterImportError("A committed import cannot be canceled.", status_code=409)
        if batch.status == RosterImportBatch.Status.CANCELED:
            return batch
        scrub_batch(batch, RosterImportBatch.Status.CANCELED)
    return batch
