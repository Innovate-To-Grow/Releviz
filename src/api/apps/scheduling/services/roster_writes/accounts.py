from django.contrib.auth import get_user_model

from apps.authn.models import ContactEmail
from apps.scheduling.models import Event, Participant, RosterImportRow
from apps.scheduling.services.import_rows.duplicates import managed_key
from apps.scheduling.services.roster.errors import RosterImportError


def _resolve_members(rows: list[RosterImportRow]):
    emails = [row.email for row in rows]
    Member = get_user_model()
    initial_contacts = list(
        ContactEmail.objects.filter(email_address__in=emails).only(
            "pk",
            "email_address",
            "member_id",
        )
    )
    initial_member_ids = sorted(
        {contact.member_id for contact in initial_contacts if contact.member_id is not None},
        key=str,
    )
    locked_members = {
        member.pk: member
        for member in Member.objects.select_for_update()
        .filter(pk__in=initial_member_ids)
        .order_by("pk")
    }
    locked_contacts = list(
        ContactEmail.objects.select_for_update()
        .filter(email_address__in=emails)
        .order_by("email_address")
    )
    if any(
        contact.member_id is not None and contact.member_id not in locked_members
        for contact in locked_contacts
    ):
        raise RosterImportError(
            "An account changed while participants were being imported; retry the commit.",
            status_code=409,
        )
    contacts = {}
    for contact in locked_contacts:
        if contact.member_id is not None:
            contact.member = locked_members[contact.member_id]
        contacts[contact.email_address.lower()] = contact
    new_members = []
    new_contacts = []
    orphan_contacts = []
    resolved = {}
    names = {row.email: row.name for row in rows}

    for email in emails:
        contact = contacts.get(email)
        if contact is not None and contact.member_id is not None:
            member = contact.member
            if not member.is_active:
                raise RosterImportError(
                    "An imported email belongs to an inactive account.",
                    status_code=409,
                )
            if getattr(member, "access_level", "full") == "full" and not contact.verified:
                raise RosterImportError(
                    "An imported email belongs to an unverified full account.",
                    status_code=409,
                )
            resolved[email] = member
            continue

        member = Member(
            email=email,
            first_name=names[email],
            is_active=True,
            access_level=Member.AccessLevel.TEMPORARY,
        )
        member.set_unusable_password()
        new_members.append(member)
        resolved[email] = member
        if contact is None:
            new_contacts.append(
                ContactEmail(
                    member=member,
                    email_address=email,
                    email_type="primary",
                    verified=False,
                )
            )
        else:
            contact.member = member
            contact.email_type = "primary"
            contact.verified = False
            orphan_contacts.append(contact)

    if new_members:
        Member.objects.bulk_create(new_members)
    if new_contacts:
        ContactEmail.objects.bulk_create(new_contacts)
    if orphan_contacts:
        ContactEmail.objects.bulk_update(
            orphan_contacts,
            ["member", "email_type", "verified", "updated_at"],
        )
    member_ids = [member.pk for member in resolved.values()]
    if len(set(member_ids)) != len(member_ids):
        raise RosterImportError(
            "Two imported email addresses resolve to the same account.",
            status_code=409,
        )
    return resolved


def _managed_participants(event: Event) -> dict:
    """The event's organizer-managed people keyed by filing address and name."""

    managed = {}
    for participant in (
        Participant.objects.select_for_update()
        .filter(event=event, organizer_managed=True)
        .order_by("pk")
    ):
        managed.setdefault(
            managed_key(participant.contact_email, participant.participant_name), participant
        )
    return managed


def _managed_member(name: str):
    """An identity-less member for a person with no email of their own."""

    Member = get_user_model()
    member = Member(
        email="",
        first_name=name,
        is_active=True,
        access_level=Member.AccessLevel.TEMPORARY,
    )
    member.set_unusable_password()
    return member
