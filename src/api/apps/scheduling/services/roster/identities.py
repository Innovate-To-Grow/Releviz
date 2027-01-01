from django.contrib.auth import get_user_model

from apps.authn.models import ContactEmail
from apps.scheduling.services.invitations.errors import (
    INACTIVE_ACCOUNT_MESSAGE,
    UNVERIFIED_FULL_ACCOUNT_MESSAGE,
    ManagedParticipantError,
)


def resolve_roster_member(normalized_email: str, normalized_name: str):
    """The member behind a roster address, as ``(member, contact, member_created)``.

    Email is the global identity key: the account that owns the address is
    reused, and an unknown (or orphaned) address gets a fresh passwordless,
    unverified temporary member named ``normalized_name``. The contact row is
    locked.
    """

    contact = (
        ContactEmail.objects.select_for_update(of=("self",))
        .select_related("member")
        .filter(email_address__iexact=normalized_email)
        .first()
    )

    def create_temporary_member():
        Member = get_user_model()
        candidate = Member(
            email=normalized_email,
            first_name=normalized_name,
            is_active=True,
            access_level="temporary",
        )
        candidate.set_unusable_password()
        candidate.save()
        return candidate

    def claim_orphan_contact(orphan, candidate):
        orphan.member = candidate
        orphan.email_type = "primary"
        orphan.verified = False
        orphan.save(update_fields=["member", "email_type", "verified", "updated_at"])

    member_created = False
    if contact is None:
        candidate = create_temporary_member()
        contact, contact_created = ContactEmail.objects.get_or_create(
            email_address=normalized_email,
            defaults={
                "member": candidate,
                "email_type": "primary",
                "verified": False,
            },
        )
        if contact_created:
            member = candidate
            member_created = True
        elif contact.member_id is None:
            claim_orphan_contact(contact, candidate)
            member = candidate
            member_created = True
        else:
            member = contact.member
            candidate.delete()
    elif contact.member_id is None:
        member = create_temporary_member()
        claim_orphan_contact(contact, member)
        member_created = True
    else:
        member = contact.member
    return member, contact, member_created


def check_roster_member_usable(member, contact) -> None:
    """Refuse addresses whose account cannot take part in an event."""

    if not member.is_active:
        raise ManagedParticipantError(INACTIVE_ACCOUNT_MESSAGE, status_code=409)

    if (
        contact.member_id is not None
        and getattr(member, "access_level", "full") == "full"
        and not contact.verified
    ):
        raise ManagedParticipantError(UNVERIFIED_FULL_ACCOUNT_MESSAGE, status_code=409)
