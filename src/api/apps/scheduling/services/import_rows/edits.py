import math

from apps.scheduling.models import RosterImportBatch, RosterImportRow
from apps.scheduling.services.import_rows.accounts import apply_account_rules
from apps.scheduling.services.import_rows.duplicates import apply_duplicate_rules
from apps.scheduling.services.import_rows.validation import (
    normalize_group_cell,
    validate_identity_fields,
    validate_phone,
)
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_imports.limits import MAX_ROSTER_ROWS
from apps.scheduling.services.roster_imports.mapping import parse_included
from apps.scheduling.services.roster_imports.normalization import (
    active_rows,
    batch_organizer_addresses,
    rows_summary,
)


def _apply_row_updates(batch: RosterImportBatch, updates) -> None:
    if not isinstance(updates, list):
        raise RosterImportError("rowUpdates must be an array.")
    if len(updates) > MAX_ROSTER_ROWS:
        raise RosterImportError(f"rowUpdates may contain at most {MAX_ROSTER_ROWS} rows.")
    identifiers = [str(item.get("id") or "") for item in updates if isinstance(item, dict)]
    if len(identifiers) != len(updates) or len(set(identifiers)) != len(identifiers):
        raise RosterImportError("Each rowUpdates entry must have a unique id.")
    all_rows = active_rows(batch)
    rows = {str(row.pk): row for row in all_rows if str(row.pk) in set(identifiers)}
    addresses = batch_organizer_addresses(batch)
    if len(rows) != len(updates):
        raise RosterImportError("A rowUpdates id does not belong to this preview.")

    for item in updates:
        row = rows[str(item["id"])]
        name = row.name
        email = row.email
        phone = row.phone
        group_name = row.group_name
        if "name" in item:
            name = str(item.get("name") or "").strip()
        if "email" in item:
            email = str(item.get("email") or "").strip().lower()
        if "phone" in item:
            phone = str(item.get("phone") or "").strip()
        if "group" in item or "groupName" in item:
            group_name = normalize_group_cell(item.get("group", item.get("groupName")) or "")
        identity_errors = validate_identity_fields(name, email, group_name, addresses=addresses)
        identity_errors.extend(validate_phone(phone))
        row.name = name[:100]
        row.email = email[:254]
        row.phone = phone[:32]
        row.group_name = group_name
        if "weight" in item:
            try:
                weight = float(item.get("weight"))
            except (TypeError, ValueError) as exc:
                raise RosterImportError("rowUpdates.weight must be between 0 and 1.") from exc
            if not math.isfinite(weight) or weight < 0 or weight > 1:
                raise RosterImportError("rowUpdates.weight must be between 0 and 1.")
            row.weight = weight
        if "included" in item:
            row.included = parse_included(item.get("included"), label="rowUpdates.included")
        if "selected" in item:
            row.selected = parse_included(item.get("selected"), label="rowUpdates.selected")
        row.validation_errors = identity_errors
        row.duplicate_status = RosterImportRow.DuplicateStatus.UNIQUE

    apply_duplicate_rules(all_rows, addresses)
    apply_account_rules(all_rows, addresses)
    if rows_summary(all_rows)["valid"] > MAX_ROSTER_ROWS:
        raise RosterImportError(
            f"An import may contain at most {MAX_ROSTER_ROWS} valid participants."
        )
    RosterImportRow.objects.bulk_update(
        all_rows,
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
    batch.summary = rows_summary(all_rows)
    batch.save(update_fields=["summary", "updated_at"])
