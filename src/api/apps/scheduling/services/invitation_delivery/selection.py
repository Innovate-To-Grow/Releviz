from apps.authn.models import ContactEmail
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.services.invitations.previews import invitation_email_preview
from apps.scheduling.services.roster_queries.records import DELIVERY_QUEUED


def _primary_addresses(member_ids) -> dict:
    """Each member's primary contact address, keyed by member id, in one query.

    The same address ``Member.get_primary_email`` returns: the oldest primary
    contact email. Members without one are left out.
    """

    addresses = {}
    contacts = (
        ContactEmail.objects.filter(member_id__in=member_ids, email_type="primary")
        .order_by("created_at")
        .values_list("member_id", "email_address")
    )
    for member_id, address in contacts:
        addresses.setdefault(member_id, address)
    return addresses


def _roster_recipients(
    event: Event,
    participants: list[Participant],
    *,
    resend: bool,
    queued_invitation_ids=frozenset(),
) -> tuple[list[tuple[Participant, str]], dict]:
    """Split ``participants`` into who a send emails, at which address, and why the rest wait.

    The preview and the send both go through here, so the counts an
    organizer confirms are the ones the send acts on. Skips, in the order
    they are decided: the organizer's own row, people with no address of
    their own, an invitation email still in flight, and (unless ``resend``)
    an invitation already sent. Failed deliveries never reached the person,
    so a plain send tries them again. ``queued_invitation_ids`` are the
    invitations a replayed request queued itself; they count as its sends.

    ``participants`` are roster rows (``roster_queryset``): each person's
    latest invitation and where its newest email stands are read from the
    row's annotations, so the send skips exactly the rows the listing shows
    as sending. Someone with no invitation is emailed at their primary
    address, looked up for the whole selection at once rather than one
    person at a time under the event lock.
    """

    primary_addresses = _primary_addresses(
        [
            participant.member_id
            for participant in participants
            if participant.roster_invitation_id is None
        ]
    )

    recipients = []
    skipped = {"alreadyInvited": 0, "noEmail": 0, "organizer": 0, "inFlight": 0}
    for participant in participants:
        # The organizer's own row answers for itself and is never invited.
        if participant.member_id == event.organizer_id:
            skipped["organizer"] += 1
            continue
        # Someone the organizer manages is filed under the organizer's own
        # address and has none to resolve.
        if participant.organizer_managed:
            skipped["noEmail"] += 1
            continue
        invitation_id = participant.roster_invitation_id
        if invitation_id is not None:
            email = participant.roster_invitation_email
        else:
            email = primary_addresses.get(participant.member_id, "").strip().lower()
        if not email:
            skipped["noEmail"] += 1
            continue
        if invitation_id is not None and invitation_id not in queued_invitation_ids:
            if participant.roster_invitation_delivery == DELIVERY_QUEUED:
                skipped["inFlight"] += 1
                continue
            if participant.roster_invitation_first_sent is not None and not resend:
                skipped["alreadyInvited"] += 1
                continue
        recipients.append((participant, email))
    return recipients, skipped


def _roster_invitation_preview(event: Event, participant: Participant, email: str) -> dict:
    """The invitation a send would queue for ``participant`` at ``email``.

    The send reuses the event's invitation to ``email``, keeping its message,
    or creates one without a message. ``email`` is the row's own address (its
    latest invitation's, else its account's primary one), so the account the
    send resolves it to is the row's, and that account's access level picks
    the link and wording. The preview renders an unsaved invitation like
    that: nothing is written, and the link carries no real token.
    """

    custom_message = (
        event.invitations.filter(email=email).values_list("custom_message", flat=True).first()
    )
    invitation = EventInvitation(
        event=event,
        member=participant.member,
        email=email,
        custom_message=custom_message or "",
    )
    return invitation_email_preview(invitation, name=participant.participant_name, reminder=False)
