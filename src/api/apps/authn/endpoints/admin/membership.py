from django.db import IntegrityError, transaction

from apps.authn.models import ContactEmail
from apps.authn.models.members.admin_invitation import AdminInvitation

Member = None  # resolved lazily


def _get_member_model():
    global Member
    if Member is None:
        from django.contrib.auth import get_user_model

        Member = get_user_model()
    return Member


class InvitationMembershipMixin:
    # noinspection PyMethodMayBeStatic
    def _get_invitation(self, token, *, for_update=False):
        queryset = AdminInvitation.objects
        if for_update:
            queryset = queryset.select_for_update()
        try:
            invitation = queryset.get(token=token)
        except AdminInvitation.DoesNotExist:
            return None

        if not invitation.is_valid:
            if (
                for_update
                and invitation.status == AdminInvitation.Status.PENDING
                and invitation.is_expired
            ):
                invitation.mark_expired()
            return None

        return invitation

    # noinspection PyMethodMayBeStatic
    def _get_verified_member(self, invitation, *, for_update=False):
        queryset = ContactEmail.objects
        if for_update:
            queryset = queryset.select_for_update()
        contact = (
            queryset.filter(
                email_address__iexact=invitation.email,
                verified=True,
                member__isnull=False,
            )
            .select_related("member")
            .first()
        )
        if contact is None:
            return None
        if for_update:
            return _get_member_model().objects.select_for_update().get(pk=contact.member_id)
        return contact.member

    # noinspection PyMethodMayBeStatic
    def _get_contact_for_update(self, invitation):
        return (
            ContactEmail.objects.select_for_update()
            .filter(email_address__iexact=invitation.email)
            .first()
        )

    # noinspection PyMethodMayBeStatic
    def _resolve_invitation_contact(self, contact, candidate):
        # A verified address is an established identity. If another transaction
        # verified it while this invitation was being accepted, keep its owner
        # and upgrade that account instead of moving the address.
        if contact.verified and contact.member_id is not None:
            return _get_member_model().objects.select_for_update().get(pk=contact.member_id)

        # An unverified address is not yet an established identity. Possession
        # of the emailed invitation proves control, so it may be claimed by the
        # newly-created account while the contact row is locked.
        contact.member = candidate
        contact.email_type = "primary"
        contact.verified = True
        contact.save(update_fields=["member", "email_type", "verified", "updated_at"])
        return candidate

    # noinspection PyMethodMayBeStatic
    def _attach_invitation_email(self, member, invitation):
        contact = self._get_contact_for_update(invitation)
        if contact is not None:
            return self._resolve_invitation_contact(contact, member)

        # select_for_update cannot lock an absent row. Keep the insert inside
        # its own savepoint so a concurrent case-insensitive insert can be
        # resolved without poisoning the surrounding invitation transaction.
        try:
            with transaction.atomic():
                ContactEmail.objects.create(
                    member=member,
                    email_address=invitation.email,
                    email_type="primary",
                    verified=True,
                    subscribe=True,
                )
        except IntegrityError:
            contact = self._get_contact_for_update(invitation)
            if contact is None:
                raise
            return self._resolve_invitation_contact(contact, member)

        return member

    # noinspection PyMethodMayBeStatic
    def _upgrade_member(self, member, invitation):
        member.is_staff = True
        member.is_active = True
        # Only verified contacts reach this path and temporary contacts are created
        # unverified, so no temporary member is upgraded here. If that changes, claim
        # their event responses the way ``_complete_registration`` (auth/completion.py) does.
        member.access_level = member.AccessLevel.FULL
        member.save(update_fields=["is_staff", "is_active", "access_level", "updated_at"])
        invitation.mark_accepted(member)
