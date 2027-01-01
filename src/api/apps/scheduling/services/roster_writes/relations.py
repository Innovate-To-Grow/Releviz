from apps.scheduling.models import EventInvitation, Weight


def _write_invitations(event, organizer, account_rows, members):
    invitations = {
        invitation.email: invitation
        for invitation in EventInvitation.objects.select_for_update().filter(
            event=event,
            email__in=[row.email for row in account_rows],
        )
    }
    new_invitations = []
    changed_invitations = []
    for row in account_rows:
        member = members[row.email]
        invitation = invitations.get(row.email)
        if invitation is None:
            new_invitations.append(
                EventInvitation(
                    event=event,
                    email=row.email,
                    member=member,
                    invited_by=organizer,
                )
            )
            continue
        changed = False
        if invitation.member_id != member.pk:
            invitation.member = member
            changed = True
        if invitation.invited_by_id is None:
            invitation.invited_by = organizer
            changed = True
        if changed:
            changed_invitations.append(invitation)
    if new_invitations:
        EventInvitation.objects.bulk_create(new_invitations)
    if changed_invitations:
        EventInvitation.objects.bulk_update(
            changed_invitations,
            ["member", "invited_by", "updated_at"],
        )


def _write_weights(event, rows, row_participants):
    participant_ids = [participant.pk for participant in row_participants]
    weights = {
        weight.participant_id: weight
        for weight in Weight.objects.select_for_update().filter(
            event=event,
            participant_id__in=participant_ids,
        )
    }
    new_weights = []
    changed_weights = []
    for row, participant in zip(rows, row_participants, strict=True):
        weight = weights.get(participant.pk)
        if weight is None:
            new_weights.append(
                Weight(
                    event=event,
                    participant=participant,
                    weight=row.weight,
                    included=row.included,
                )
            )
        elif float(weight.weight) != float(row.weight) or weight.included != row.included:
            weight.weight = row.weight
            weight.included = row.included
            changed_weights.append(weight)
    if new_weights:
        Weight.objects.bulk_create(new_weights)
    if changed_weights:
        Weight.objects.bulk_update(changed_weights, ["weight", "included", "updated_at"])
