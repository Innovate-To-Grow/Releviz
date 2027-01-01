"""Participant groups: the group cell grammar and membership writes.

A group cell (an import column, a row input, or a ``group`` payload key)
holds zero or more names separated by ``;`` or ``,``, so a name can contain
neither. Stored and served cells always use ``; ``. The reserved token
``ALL`` marks a person as a member of every group, including groups created
later.
"""

import re

from apps.scheduling.services.roster.errors import RosterImportError

ALL_GROUPS_TOKEN = "ALL"

GROUP_SEPARATOR = ";"

GROUP_SEPARATORS = (GROUP_SEPARATOR, ",")

_SPLIT_GROUP_CELL = re.compile("[" + re.escape("".join(GROUP_SEPARATORS)) + "]")

MAX_GROUP_NAME_LENGTH = 100

MAX_GROUPS_PER_CELL = 100

GROUP_TOO_LONG_MESSAGE = f"group is too long (max {MAX_GROUP_NAME_LENGTH})."

TOO_MANY_GROUPS_MESSAGE = f"group may list at most {MAX_GROUPS_PER_CELL} names."


def validate_group_name(name) -> str:
    """Return the stripped name or raise a ``RosterImportError``."""

    normalized = str(name if name is not None else "").strip()
    if not normalized:
        raise RosterImportError("Group name is required.")
    if normalized.upper() == ALL_GROUPS_TOKEN:
        raise RosterImportError(f"{ALL_GROUPS_TOKEN} is reserved for every group.")
    if any(separator in normalized for separator in GROUP_SEPARATORS):
        raise RosterImportError(f"Group names cannot contain {' or '.join(GROUP_SEPARATORS)}.")
    if len(normalized) > MAX_GROUP_NAME_LENGTH:
        raise RosterImportError(GROUP_TOO_LONG_MESSAGE)
    return normalized


def validate_group_names(names) -> list[str]:
    """Validate a list of names, dropping later case variants of the same name."""

    if len(names) > MAX_GROUPS_PER_CELL:
        raise RosterImportError(TOO_MANY_GROUPS_MESSAGE)
    validated = []
    seen = set()
    for name in names:
        normalized = validate_group_name(name)
        key = normalized.lower()
        if key not in seen:
            seen.add(key)
            validated.append(normalized)
    return validated


def parse_group_cell(value) -> tuple[bool, list[str]]:
    """Split a cell into ``(all_groups, names)``.

    Names are deduplicated case-insensitively keeping the first spelling;
    blank tokens are dropped.
    """

    if value is not None and not isinstance(value, str):
        raise RosterImportError("group must be a string.")
    cell = (value or "").strip()
    if not cell:
        return False, []
    all_groups = False
    names = []
    seen = set()
    for token in _SPLIT_GROUP_CELL.split(cell):
        name = token.strip()
        if not name:
            continue
        if name.upper() == ALL_GROUPS_TOKEN:
            all_groups = True
            continue
        if len(name) > MAX_GROUP_NAME_LENGTH:
            raise RosterImportError(GROUP_TOO_LONG_MESSAGE)
        key = name.lower()
        if key in seen:
            continue
        seen.add(key)
        names.append(name)
    if len(names) > MAX_GROUPS_PER_CELL:
        raise RosterImportError(TOO_MANY_GROUPS_MESSAGE)
    return all_groups, names


def format_group_cell(all_groups: bool, names) -> str:
    tokens = [ALL_GROUPS_TOKEN] if all_groups else []
    tokens.extend(names)
    return f"{GROUP_SEPARATOR} ".join(tokens)
