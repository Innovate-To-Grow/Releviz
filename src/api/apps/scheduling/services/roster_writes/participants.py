from django.contrib.auth import get_user_model

from apps.scheduling.models import Event, Participant, RosterImportRow, UserEvent
from apps.scheduling.services.import_rows.duplicates import managed_key
from apps.scheduling.services.roster_groups import add_memberships, parse_group_cell
from apps.scheduling.services.roster_writes.accounts import _managed_member
from apps.scheduling.services.roster_writes.capacity import _lock_existing_participants
from apps.scheduling.services.roster_writes.relations import _write_invitations, _write_weights
from apps.scheduling.services.slots.availability import default_availability


def _write_roster(
    event: Event,
    organizer,
    rows: list[RosterImportRow],
    *,
    members: dict,
    addresses,
):
    account_rows, existing, managed = _lock_existing_participants(event, rows, members, addresses)
    new_members = []
    new_participants = []
    changed_participants = []
    invitation_emails = []
    # People with an address of their own that this import put on the roster,
    # new or back from hidden, in row order.
    added_participants = []
    # The roster entry behind each row, in row order.
    row_participants = []
    # (participant, (all_groups, names)) for every row whose cell names groups.
    # On merge a cell adds to what an existing person is already in and never
    # removes a membership, so a blank cell leaves them alone; rebuild deleted
    # every group first, so there the cell is the whole membership.
    assignments = []
    for sort_order, row in enumerate(rows, 1):
        organizer_managed = addresses.manages(row.email)
        if organizer_managed:
            contact_email = addresses.contact_for(row.email)
            member = None
            participant = managed.get(managed_key(contact_email, row.name))
        else:
            contact_email = ""
            member = members[row.email]
            participant = existing.get(member.pk)
        all_groups, group_names = parse_group_cell(row.group_name)
        if participant is None:
            if organizer_managed:
                member = _managed_member(row.name)
                new_members.append(member)
            else:
                invitation_emails.append(row.email)
            participant = Participant(
                event=event,
                member=member,
                participant_name=row.name,
                contact_email=contact_email,
                contact_phone=row.phone,
                organizer_managed=organizer_managed,
                availability_inperson=default_availability(event),
                availability_virtual=default_availability(event),
                all_groups=all_groups,
                sort_order=sort_order,
            )
            new_participants.append(participant)
            if not organizer_managed:
                added_participants.append(participant)
            if group_names:
                assignments.append((participant, (all_groups, group_names)))
        else:
            restored = participant.hidden
            changed = False
            values = {"participant_name": row.name, "hidden": False}
            # A sheet without a phone column, or an empty cell, keeps the phone
            # the organizer already has on file.
            if row.phone:
                values["contact_phone"] = row.phone
            for field, value in values.items():
                if getattr(participant, field) != value:
                    setattr(participant, field, value)
                    changed = True
            if changed:
                participant.version += 1
                changed_participants.append(participant)
            if restored and not organizer_managed:
                invitation_emails.append(row.email)
                added_participants.append(participant)
            if all_groups or group_names:
                assignments.append((participant, (all_groups, group_names)))
        row_participants.append(participant)

    if new_members:
        get_user_model().objects.bulk_create(new_members)
    if new_participants:
        Participant.objects.bulk_create(new_participants)
    if assignments:
        # Membership edits on people already on the roster bump their version
        # like any other identity change; new rows carry their version already.
        bumped = {participant.pk for participant in changed_participants}
        existing_by_pk = {
            participant.pk: participant for participant in [*existing.values(), *managed.values()]
        }
        for participant_id in add_memberships(event=event, assignments=assignments):
            participant = existing_by_pk.get(participant_id)
            if participant is not None and participant.pk not in bumped:
                participant.version += 1
                changed_participants.append(participant)
    if changed_participants:
        Participant.objects.bulk_update(
            changed_participants,
            ["participant_name", "contact_phone", "hidden", "version", "updated_at"],
        )

    UserEvent.objects.bulk_create(
        [
            UserEvent(member_id=participant.member_id, event=event, role="participant")
            for participant in row_participants
        ],
        ignore_conflicts=True,
    )

    _write_invitations(event, organizer, account_rows, members)
    _write_weights(event, rows, row_participants)

    def emailable_ids(participants):
        # Roster ids of the people an invitation could reach: not someone the
        # organizer manages, and not the organizer.
        return [
            str(participant.pk)
            for participant in participants
            if not participant.organizer_managed and participant.member_id != event.organizer_id
        ]

    return (
        len(new_participants),
        len(rows) - len(new_participants),
        invitation_emails,
        {
            "addedParticipantIds": emailable_ids(added_participants),
            "importedParticipantIds": emailable_ids(row_participants),
        },
    )
