"""Create, edit, expire, and cancel roster import previews."""

from django.db import transaction
from django.utils import timezone

from apps.scheduling.models import Event, RosterImportBatch, RosterImportRow
from apps.scheduling.services.import_rows.edits import _apply_row_updates
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_imports.expiry import require_preview
from apps.scheduling.services.roster_imports.normalization import normalize_import_batch

from .limits import PREVIEW_LIFETIME
from .mapping import MAPPING_KEYS, auto_mapping, mapping_index, parse_defaults, worksheet_metadata
from .parsing import parse_roster_source


def _header_values(batch: RosterImportBatch, worksheet: str, header_row: int) -> list:
    row = batch.rows.filter(worksheet=worksheet, row_number=header_row).first()
    if row is None:
        raise RosterImportError("headerRow does not identify a non-empty row in the worksheet.")
    return row.raw_values


def create_roster_import(
    *,
    event: Event,
    created_by,
    uploaded_file=None,
    pasted_text=None,
    requested_source="",
) -> RosterImportBatch:
    source_type, source_label, raw_rows = parse_roster_source(
        uploaded_file=uploaded_file,
        pasted_text=pasted_text,
        requested_source=requested_source,
    )
    metadata = worksheet_metadata(raw_rows)
    selected = metadata[0]["name"] if len(metadata) == 1 else ""
    header_row = metadata[0]["defaultHeaderRow"] if selected else 1
    headers = metadata[0]["headers"] if selected else []
    mapping = auto_mapping(headers) if selected else {}
    with transaction.atomic():
        batch = RosterImportBatch.objects.create(
            event=event,
            created_by=created_by,
            source_type=source_type,
            source_label=source_label,
            worksheets=metadata,
            selected_worksheet=selected,
            header_row=header_row,
            column_mapping=mapping,
            defaults={"group": "", "weight": 1.0, "included": True},
            expires_at=timezone.now() + PREVIEW_LIFETIME,
        )
        RosterImportRow.objects.bulk_create(
            [
                RosterImportRow(
                    batch=batch,
                    worksheet=row["worksheet"],
                    row_number=row["row_number"],
                    raw_values=row["raw_values"],
                )
                for row in raw_rows
            ]
        )
        normalize_import_batch(batch)
    return batch


def update_roster_import(*, batch: RosterImportBatch, data) -> RosterImportBatch:
    with transaction.atomic():
        batch = RosterImportBatch.objects.select_for_update().get(pk=batch.pk)
        require_preview(batch)
        mapping_changed = False
        if "worksheet" in data:
            worksheet = str(data.get("worksheet") or "")
            if worksheet not in {item["name"] for item in batch.worksheets}:
                raise RosterImportError("worksheet was not found in this import.")
            batch.selected_worksheet = worksheet
            first_row = batch.rows.filter(worksheet=worksheet).order_by("row_number").first()
            if first_row is None:
                raise RosterImportError("worksheet contains no non-empty rows.")
            if "headerRow" not in data:
                batch.header_row = first_row.row_number
            mapping_changed = True
        if "headerRow" in data:
            header_row = data.get("headerRow")
            if isinstance(header_row, bool) or not isinstance(header_row, int) or header_row < 1:
                raise RosterImportError("headerRow must be a positive integer.")
            batch.header_row = header_row
            mapping_changed = True
        if not batch.selected_worksheet:
            raise RosterImportError("Select a worksheet before mapping columns.")
        headers = _header_values(batch, batch.selected_worksheet, batch.header_row)

        if "columnMapping" in data:
            supplied = data.get("columnMapping")
            if not isinstance(supplied, dict):
                raise RosterImportError("columnMapping must be an object.")
            unknown = set(supplied) - MAPPING_KEYS
            if unknown:
                raise RosterImportError(f"Unknown mapped field: {sorted(unknown)[0]}.")
            mapping = {
                field: mapping_index(value, headers, field)
                for field, value in supplied.items()
                if value is not None and value != ""
            }
            if "name" not in mapping or "email" not in mapping:
                raise RosterImportError("columnMapping must include name and email.")
            if len(set(mapping.values())) != len(mapping):
                raise RosterImportError("Each mapped field must use a different column.")
            batch.column_mapping = mapping
            mapping_changed = True
        elif mapping_changed:
            batch.column_mapping = auto_mapping(headers)

        if "defaults" in data:
            batch.defaults = parse_defaults(data.get("defaults"))
            mapping_changed = True
        batch.save(
            update_fields=[
                "selected_worksheet",
                "header_row",
                "column_mapping",
                "defaults",
                "updated_at",
            ]
        )
        if mapping_changed:
            normalize_import_batch(batch)
        if "rowUpdates" in data:
            _apply_row_updates(batch, data.get("rowUpdates"))
    return batch
