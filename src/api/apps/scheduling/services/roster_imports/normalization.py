"""Normalize preview rows and flag duplicates and validation errors."""

import math

from apps.scheduling.models import RosterImportBatch, RosterImportRow
from apps.scheduling.services.import_rows.accounts import apply_account_rules
from apps.scheduling.services.import_rows.duplicates import apply_duplicate_rules
from apps.scheduling.services.import_rows.validation import (
    normalize_group_cell,
    validate_identity_fields,
    validate_phone,
)
from apps.scheduling.services.invitations.addresses import (
    NO_ORGANIZER_ADDRESSES,
    OrganizerAddresses,
    organizer_addresses,
)
from apps.scheduling.services.roster.errors import RosterImportError

from .limits import MAX_ROSTER_ROWS
from .mapping import display_cell, parse_included


def batch_organizer_addresses(batch: RosterImportBatch) -> OrganizerAddresses:
    return organizer_addresses(batch.event.organizer_id)


def _mapped_value(row: RosterImportRow, mapping: dict, field: str):
    if field not in mapping:
        return None, None
    index = mapping[field]
    value = row.raw_values[index] if index < len(row.raw_values) else ""
    if isinstance(value, dict) and "formula" in value:
        return None, f"{field} cannot contain a formula."
    if isinstance(value, str) and value.lstrip().startswith("="):
        return None, f"{field} cannot contain a formula."
    return value, None


def _normalize_row(
    row: RosterImportRow,
    mapping: dict,
    defaults: dict,
    addresses: OrganizerAddresses = NO_ORGANIZER_ADDRESSES,
) -> None:
    errors = []
    raw_name, error = _mapped_value(row, mapping, "name")
    if error:
        errors.append(error)
    raw_email, error = _mapped_value(row, mapping, "email")
    if error:
        errors.append(error)
    if "name" not in mapping:
        errors.append("Map a name column.")
    if "email" not in mapping:
        errors.append("Map an email column.")

    raw_phone, error = _mapped_value(row, mapping, "phone")
    if error:
        errors.append(error)
    raw_group, error = _mapped_value(row, mapping, "group")
    if error:
        errors.append(error)
    raw_weight, error = _mapped_value(row, mapping, "weight")
    if error:
        errors.append(error)
    raw_included, error = _mapped_value(row, mapping, "included")
    if error:
        errors.append(error)

    name = display_cell(raw_name)
    email = display_cell(raw_email).lower()
    phone = display_cell(raw_phone) if "phone" in mapping else ""
    group_cell = display_cell(raw_group) if "group" in mapping else defaults.get("group") or ""
    group_name = normalize_group_cell(group_cell)
    weight = defaults.get("weight", 1.0)
    if "weight" in mapping and raw_weight not in {None, ""}:
        try:
            weight = float(raw_weight)
            if not math.isfinite(weight) or weight < 0 or weight > 1:
                raise ValueError
        except (TypeError, ValueError):
            errors.append("weight must be between 0 and 1.")
            weight = 1.0
    included = defaults.get("included", True)
    if "included" in mapping and raw_included not in {None, ""}:
        try:
            included = parse_included(raw_included)
        except RosterImportError as exc:
            errors.append(str(exc))
            included = True

    errors.extend(validate_identity_fields(name, email, group_name, addresses=addresses))
    errors.extend(validate_phone(phone))
    row.name = name[:100]
    row.email = email[:254]
    row.phone = phone[:32]
    row.group_name = group_name
    row.weight = weight
    row.included = included
    row.selected = True
    row.validation_errors = list(dict.fromkeys(errors))
    row.duplicate_status = RosterImportRow.DuplicateStatus.UNIQUE


def rows_summary(rows: list[RosterImportRow]) -> dict:
    selected = [row for row in rows if row.selected]
    valid = [row for row in selected if not row.validation_errors]
    conflicts = [
        row for row in selected if row.duplicate_status == RosterImportRow.DuplicateStatus.CONFLICT
    ]
    merged = [
        row for row in rows if row.duplicate_status == RosterImportRow.DuplicateStatus.IDENTICAL
    ]
    # Every row lands in exactly one of the last four: it goes in as it is,
    # it needs a hand first, it folded into another row, or it was left out.
    return {
        "total": len(rows),
        "selected": len(selected),
        "valid": len(valid),
        "invalid": len(selected) - len(valid),
        "conflicts": len(conflicts),
        "ready": len(valid),
        "needsFix": len(selected) - len(valid),
        "mergedDuplicates": len(merged),
        "skipped": len(rows) - len(selected) - len(merged),
    }


def active_rows(batch: RosterImportBatch) -> list[RosterImportRow]:
    if not batch.selected_worksheet:
        return []
    return list(
        batch.rows.filter(
            worksheet=batch.selected_worksheet,
            row_number__gt=batch.header_row,
        ).order_by("row_number")
    )


def normalize_import_batch(batch: RosterImportBatch) -> None:
    if not batch.selected_worksheet:
        batch.summary = rows_summary([])
        batch.save(update_fields=["summary", "updated_at"])
        return
    batch.rows.exclude(worksheet=batch.selected_worksheet).update(selected=False)
    rows = active_rows(batch)
    addresses = batch_organizer_addresses(batch)
    for row in rows:
        _normalize_row(row, batch.column_mapping or {}, batch.defaults or {}, addresses)
    apply_duplicate_rules(rows, addresses)
    apply_account_rules(rows, addresses)
    if rows_summary(rows)["valid"] > MAX_ROSTER_ROWS:
        raise RosterImportError(
            f"An import may contain at most {MAX_ROSTER_ROWS} valid participants."
        )
    if rows:
        RosterImportRow.objects.bulk_update(
            rows,
            [
                "name",
                "email",
                "phone",
                "group_name",
                "weight",
                "included",
                "selected",
                "validation_errors",
                "duplicate_status",
                "updated_at",
            ],
        )
    batch.summary = rows_summary(rows)
    batch.save(update_fields=["summary", "updated_at"])
