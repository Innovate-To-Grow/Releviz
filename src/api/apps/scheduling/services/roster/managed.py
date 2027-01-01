from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction

from apps.scheduling.models import Event, EventInvitation, Participant, UserEvent
from apps.scheduling.services.events.lifecycle import response_write_error
from apps.scheduling.services.invitations.addresses import normalize_phone
from apps.scheduling.services.invitations.errors import ManagedParticipantError
from apps.scheduling.services.roster.identities import (
    check_roster_member_usable,
    resolve_roster_member,
)
from apps.scheduling.services.roster.organizer_managed import (
    _create_or_reuse_organizer_managed_participant,
    security_logger,
)
from apps.scheduling.services.slots.availability import default_availability


@transaction.atomic
def create_or_reuse_managed_participant(
    *,
    event: Event,
    organizer,
    name: str,
    email: str,
    phone: str = "",
    organizer_managed: bool = False,
):
    """Create an event participant without sending an invitation.

    Email is the global identity key. Existing members are reused, while a new
    identity is created as a passwordless, unverified temporary member. With
    ``organizer_managed`` the address is one of the organizer's own (blank means
    their primary one) and never becomes an identity for the person.
    """

    event = Event.objects.select_for_update().get(pk=event.pk)
    if event.organizer_id != organizer.pk:
        raise ManagedParticipantError(
            "Only the organizer can create managed participants.",
            status_code=403,
        )
    write_error = response_write_error(event)
    if write_error:
        raise ManagedParticipantError(write_error, status_code=409)

    normalized_name = str(name or "").strip()
    normalized_email = str(email or "").strip().lower()
    if not normalized_name:
        raise ManagedParticipantError("Name is required.")
    if len(normalized_name) > 100:
        raise ManagedParticipantError("Name is too long (max 100).")
    if len(normalized_email) > 254:
        raise ManagedParticipantError("Email is too long (max 254).")
    if normalized_email or not organizer_managed:
        try:
            validate_email(normalized_email)
        except ValidationError as exc:
            raise ManagedParticipantError("Enter a valid email address.") from exc
    normalized_phone = normalize_phone(phone)

    if organizer_managed:
        return _create_or_reuse_organizer_managed_participant(
            event=event,
            organizer=organizer,
            name=normalized_name,
            email=normalized_email,
            phone=normalized_phone,
        )
    if organizer.contact_emails.filter(email_address__iexact=normalized_email).exists():
        raise ManagedParticipantError(
            "That is one of your own addresses. Use Add myself to add yourself as a participant, "
            'or check "No email of their own" to add a person you manage.',
            status_code=409,
            error_code="organizer_own_email",
        )

    invitation_exists = event.invitations.filter(email__iexact=normalized_email).exists()
    if (
        not invitation_exists
        and event.invitations.count() >= settings.INVITATION_MAX_EVENT_RECIPIENTS
    ):
        raise ManagedParticipantError(
            f"An event can have at most {settings.INVITATION_MAX_EVENT_RECIPIENTS} "
            "invitation recipients.",
            status_code=409,
        )

    member, contact, member_created = resolve_roster_member(normalized_email, normalized_name)

    participant_exists = event.participants.filter(member=member).exists()
    participant_limit = getattr(settings, "EVENT_MAX_PARTICIPANTS", 1000)
    if not participant_exists and event.participants.count() >= participant_limit:
        raise ManagedParticipantError(
            f"An event can have at most {participant_limit} participants.",
            status_code=409,
        )

    check_roster_member_usable(member, contact)

    participant, participant_created = Participant.objects.get_or_create(
        event=event,
        member=member,
        defaults={
            "participant_name": normalized_name,
            "contact_phone": normalized_phone,
            "availability_inperson": default_availability(event),
            "availability_virtual": default_availability(event),
        },
    )
    participant_restored = not participant_created and participant.hidden
    participant_updates = []
    if participant_restored:
        participant.hidden = False
        participant_updates.append("hidden")
        if participant.participant_name != normalized_name:
            participant.participant_name = normalized_name
            participant_updates.append("participant_name")
        participant.version += 1
        participant_updates.append("version")
    if participant_updates:
        participant.save(update_fields=[*participant_updates, "updated_at"])
    UserEvent.objects.get_or_create(member=member, event=event, role="participant")
    invitation, invitation_created = EventInvitation.objects.get_or_create(
        event=event,
        email=normalized_email,
        defaults={
            "member": member,
            "invited_by": organizer,
        },
    )
    invitation_updates = []
    if invitation.member_id != member.pk:
        invitation.member = member
        invitation_updates.append("member")
    if invitation.invited_by_id is None:
        invitation.invited_by = organizer
        invitation_updates.append("invited_by")
    if invitation_updates:
        invitation.save(update_fields=[*invitation_updates, "updated_at"])

    security_logger.info(
        (
            "managed_participant_created"
            if participant_created
            else "managed_participant_restored"
            if participant_restored
            else "managed_participant_reused"
        ),
        extra={
            "event_id": str(event.pk),
            "organizer_id": str(organizer.pk),
            "member_id": str(member.pk),
            "member_created": member_created,
            "invitation_created": invitation_created,
            "account_access": getattr(member, "access_level", "full"),
            "organizer_managed": False,
        },
    )
    return {
        "participant": participant,
        "invitation": invitation,
        "participantCreated": participant_created,
        "participantRestored": participant_restored,
        "memberCreated": member_created,
    }
