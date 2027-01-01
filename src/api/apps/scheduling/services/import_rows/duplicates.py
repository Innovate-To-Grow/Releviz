from collections import defaultdict

from apps.scheduling.models import RosterImportRow
from apps.scheduling.services.invitations.addresses import (
    NO_ORGANIZER_ADDRESSES,
    OrganizerAddresses,
)
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_groups import (
    MAX_GROUPS_PER_CELL,
    format_group_cell,
    parse_group_cell,
)

DUPLICATE_EMAIL_MESSAGE = "Conflicting duplicate email."

DUPLICATE_NAME_MESSAGE = "Conflicting duplicate name."


def _remove_duplicate_error(errors: list) -> list:
    return [
        error for error in errors if error not in {DUPLICATE_EMAIL_MESSAGE, DUPLICATE_NAME_MESSAGE}
    ]


def managed_key(address: str, name: str) -> tuple[str, str]:
    """Who a person without an email of their own is: their filing address and name."""

    return address.lower(), name.lower()


def _identity_key(row: RosterImportRow, addresses: OrganizerAddresses):
    """Rows sharing a key land on one roster entry: an account by email, or a
    person the organizer manages by filing address and name."""

    if addresses.manages(row.email):
        if not row.name:
            return None
        return ("managed", *managed_key(addresses.contact_for(row.email), row.name))
    return ("email", row.email) if row.email else None


def _merged_group_cell(rows: list[RosterImportRow]) -> str | None:
    """The union of the rows' group cells in canonical form.

    ``None`` when a cell does not parse or the union outgrows one cell: the
    rows then cannot collapse into one and are left for the organizer.
    """

    if len({row.group_name for row in rows}) == 1:
        # Byte-identical cells need no parsing: an invalid one keeps its own
        # row error and the copies still collapse into the first row.
        return rows[0].group_name
    all_groups = False
    names = []
    seen = set()
    for row in rows:
        try:
            cell_all_groups, cell_names = parse_group_cell(row.group_name)
        except RosterImportError:
            return None
        all_groups = all_groups or cell_all_groups
        for name in cell_names:
            key = name.lower()
            if key not in seen:
                seen.add(key)
                names.append(name)
    if len(names) > MAX_GROUPS_PER_CELL:
        return None
    return format_group_cell(all_groups, names)


def apply_duplicate_rules(
    rows: list[RosterImportRow],
    addresses: OrganizerAddresses = NO_ORGANIZER_ADDRESSES,
) -> None:
    """Collapse identical rows for one person and flag the ones that differ.

    Rows that agree on everything but the group cell are the same person
    listed under several groups: the first row survives with the union of
    every cell and the rest are deselected as identical.
    """

    by_identity = defaultdict(list)
    for row in rows:
        row.validation_errors = _remove_duplicate_error(row.validation_errors or [])
        if row.selected:
            row.duplicate_status = RosterImportRow.DuplicateStatus.UNIQUE
            key = _identity_key(row, addresses)
            if key is not None:
                by_identity[key].append(row)
        elif row.duplicate_status == RosterImportRow.DuplicateStatus.CONFLICT:
            row.duplicate_status = RosterImportRow.DuplicateStatus.UNIQUE

    for (kind, address, *_name), duplicates in by_identity.items():
        if len(duplicates) < 2:
            continue
        signatures = {
            (row.name, address, row.phone, float(row.weight), bool(row.included))
            for row in duplicates
        }
        merged = _merged_group_cell(duplicates) if len(signatures) == 1 else None
        if merged is not None:
            duplicates[0].group_name = merged
            for duplicate in duplicates[1:]:
                duplicate.selected = False
                duplicate.duplicate_status = RosterImportRow.DuplicateStatus.IDENTICAL
            continue
        message = DUPLICATE_NAME_MESSAGE if kind == "managed" else DUPLICATE_EMAIL_MESSAGE
        for duplicate in duplicates:
            duplicate.duplicate_status = RosterImportRow.DuplicateStatus.CONFLICT
            duplicate.validation_errors = list(
                dict.fromkeys([*(duplicate.validation_errors or []), message])
            )
