from apps.scheduling.models import RosterImportReceipt
from apps.scheduling.services.events.lifecycle import response_write_error
from apps.scheduling.services.invitations.addresses import organizer_addresses
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_imports.expiry import require_preview
from apps.scheduling.services.roster_imports.limits import MAX_ROSTER_ROWS


def _validated_selection(event, batch, organizer, mode, data):
    require_preview(batch)
    if event.organizer_id != organizer.pk:
        raise RosterImportError(
            "Only the organizer can commit a participant import.",
            status_code=403,
        )
    write_error = response_write_error(event)
    if write_error:
        raise RosterImportError(
            write_error,
            status_code=409,
        )
    if getattr(event, "final_meeting", None) is not None and event.final_meeting.active:
        raise RosterImportError(
            "Reopen this event before changing the participants of a confirmed meeting.",
            status_code=409,
        )
    if mode == RosterImportReceipt.Mode.REBUILD:
        confirmation_code = str(data.get("confirmationCode") or "").strip().upper()
        if confirmation_code != event.code.upper():
            raise RosterImportError("confirmationCode must match the event code for rebuild.")

    rows = list(
        batch.rows.select_for_update()
        .filter(
            worksheet=batch.selected_worksheet,
            row_number__gt=batch.header_row,
            selected=True,
        )
        .order_by("row_number")
    )
    if not rows:
        raise RosterImportError("Select at least one valid row.")
    invalid = [row for row in rows if row.validation_errors]
    if invalid:
        raise RosterImportError(
            "Resolve or deselect invalid rows before committing.",
            status_code=409,
            extra={"invalidRowCount": len(invalid)},
        )
    if len(rows) > MAX_ROSTER_ROWS:
        raise RosterImportError(f"An import may contain at most {MAX_ROSTER_ROWS} participants.")
    # The preview classified blank and own-address rows against the
    # organizer's addresses as they were then; refuse rather than bind
    # a row the preview never showed as it would now be imported.
    addresses = organizer_addresses(organizer.pk)
    if any(
        addresses.contact_for(row.email) not in addresses.verified
        for row in rows
        if not row.email or addresses.manages(row.email)
    ):
        raise RosterImportError(
            "Your email addresses changed after this preview was made. "
            "Review the rows again before importing.",
            status_code=409,
        )
    return rows, addresses
