"""Creation and reuse of organizer-managed participants."""

import logging

from django.conf import settings
from django.contrib.auth import get_user_model

from apps.scheduling.models import Event, Participant, UserEvent
from apps.scheduling.services.invitations.addresses import organizer_addresses
from apps.scheduling.services.invitations.errors import ManagedParticipantError
from apps.scheduling.services.slots.availability import default_availability

security_logger = logging.getLogger("releviz.security")


def _create_or_reuse_organizer_managed_participant(
    *,
    event: Event,
    organizer,
    name: str,
    email: str,
    phone: str,
) -> dict:
    """Create or restore a person whose contact address belongs to the organizer.

    The address stays the organizer's identity: the person is backed by a fresh
    temporary member with no ``ContactEmail`` and an empty ``Member.email``, so
    nothing resolves the shared address to them, and no invitation is ever
    created for them. A blank ``email`` files them under the organizer's primary
    verified address. The reuse key is (event, address, name) under the event lock.
    """

    addresses = organizer_addresses(organizer.pk)
    email = addresses.contact_for(email)
    if email not in addresses.verified:
        raise ManagedParticipantError(
            "Use one of your own verified email addresses for a person you manage."
        )

    participant = (
        Participant.objects.select_related("member")
        .filter(
            event=event,
            organizer_managed=True,
            contact_email=email,
            participant_name__iexact=name,
        )
        .first()
    )
    participant_created = participant is None
    participant_restored = False
    member_created = False
    if participant_created:
        participant_limit = getattr(settings, "EVENT_MAX_PARTICIPANTS", 1000)
        if event.participants.count() >= participant_limit:
            raise ManagedParticipantError(
                f"An event can have at most {participant_limit} participants.",
                status_code=409,
            )
        Member = get_user_model()
        member = Member(
            email="",
            first_name=name,
            is_active=True,
            access_level=Member.AccessLevel.TEMPORARY,
        )
        member.set_unusable_password()
        member.save()
        member_created = True
        participant = Participant.objects.create(
            event=event,
            member=member,
            participant_name=name,
            contact_email=email,
            contact_phone=phone,
            organizer_managed=True,
            availability_inperson=default_availability(event),
            availability_virtual=default_availability(event),
        )
    else:
        member = participant.member
        participant_restored = participant.hidden
        participant_updates = []
        if participant_restored:
            participant.hidden = False
            participant_updates.append("hidden")
            if participant.participant_name != name:
                participant.participant_name = name
                participant_updates.append("participant_name")
            participant.version += 1
            participant_updates.append("version")
        if participant_updates:
            participant.save(update_fields=[*participant_updates, "updated_at"])
    UserEvent.objects.get_or_create(member=member, event=event, role="participant")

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
            "invitation_created": False,
            "account_access": member.access_level,
            "organizer_managed": True,
        },
    )
    return {
        "participant": participant,
        "invitation": None,
        "participantCreated": participant_created,
        "participantRestored": participant_restored,
        "memberCreated": member_created,
    }
