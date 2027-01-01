from apps.scheduling.models import Participant
from apps.scheduling.services.import_rows.duplicates import managed_key
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster_imports.limits import MAX_ROSTER_ROWS
from apps.scheduling.services.roster_writes.accounts import _managed_participants


def _lock_existing_participants(event, rows, members, addresses):
    # A row under a blank email or one of the organizer's own addresses is a
    # person the organizer manages: a fresh identity-less member, found again
    # by filing address and name, that never gets an invitation. ``members``
    # resolves every other row's email to its account.
    account_rows = [row for row in rows if not addresses.manages(row.email)]
    member_ids = [members[row.email].pk for row in account_rows]
    existing = {
        participant.member_id: participant
        for participant in Participant.objects.select_for_update().filter(
            event=event,
            member_id__in=member_ids,
        )
    }
    managed = _managed_participants(event)
    managed_keys = [
        managed_key(addresses.contact_for(row.email), row.name)
        for row in rows
        if addresses.manages(row.email)
    ]
    if len(set(managed_keys)) != len(managed_keys):
        raise RosterImportError(
            "Two selected rows describe the same person without an email.",
            status_code=409,
        )
    current_member_ids = set(
        Participant.objects.filter(event=event).values_list("member_id", flat=True)
    )
    new_managed_count = sum(key not in managed for key in managed_keys)
    if len(current_member_ids | set(member_ids)) + new_managed_count > MAX_ROSTER_ROWS:
        raise RosterImportError(
            f"An event can have at most {MAX_ROSTER_ROWS} participants.",
            status_code=409,
        )
    roster_emails = {row.email for row in account_rows}
    current_invitation_emails = set(event.invitations.values_list("email", flat=True))
    if len(current_invitation_emails | roster_emails) > MAX_ROSTER_ROWS:
        raise RosterImportError(
            f"An event can have at most {MAX_ROSTER_ROWS} invitation recipients.",
            status_code=409,
        )

    return account_rows, existing, managed
