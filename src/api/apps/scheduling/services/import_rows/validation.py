from django.core.exceptions import ValidationError
from django.core.validators import validate_email

from apps.scheduling.services.invitations.addresses import (
    NO_ORGANIZER_ADDRESSES,
    OrganizerAddresses,
    phone_issue,
)
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_groups import format_group_cell, parse_group_cell

_PHONE_ERRORS = {
    "too_long": "phone is too long (max 32).",
    "invalid": "phone is invalid.",
}

UNVERIFIED_OWN_ADDRESS_MESSAGE = (
    "Verify this address on your account before using it for someone without an email."
)


def normalize_group_cell(value) -> str:
    """Return a group cell in its canonical ``ALL; A; B`` spelling.

    A cell that does not parse is kept as typed (stripped) so the organizer
    sees it next to the error ``validate_identity_fields`` reports for it.
    """

    cell = str(value if value is not None else "").strip()
    try:
        return format_group_cell(*parse_group_cell(cell))
    except RosterImportError:
        return cell


def validate_identity_fields(
    name: str,
    email: str,
    group_name: str,
    *,
    addresses: OrganizerAddresses = NO_ORGANIZER_ADDRESSES,
) -> list[str]:
    errors = []
    if not name:
        errors.append("name is required.")
    elif len(name) > 100:
        errors.append("name is too long (max 100).")
    if not email:
        # A blank email is someone the organizer manages, filed under their
        # primary address; without a verified one there is nowhere to file them.
        if not addresses.default:
            errors.append("email is required.")
    elif len(email) > 254:
        errors.append("email is too long (max 254).")
    elif email in addresses.owned:
        if email not in addresses.verified:
            errors.append(UNVERIFIED_OWN_ADDRESS_MESSAGE)
    else:
        try:
            validate_email(email)
        except ValidationError:
            errors.append("email is invalid.")
    try:
        parse_group_cell(group_name)
    except RosterImportError as exc:
        errors.append(str(exc))
    return errors


def validate_phone(phone: str) -> list[str]:
    issue = phone_issue(phone)
    return [_PHONE_ERRORS[issue]] if issue else []
