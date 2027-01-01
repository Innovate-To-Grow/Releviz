"""Coverage for serializer helpers, register, and unified-auth serializers."""

from apps.authn.models import ContactEmail, Member


def _member(email=None, *, contact_verified=True, **kw):
    member = Member.objects.create_user(
        password="StrongPass123!",
        first_name=kw.pop("first_name", "A"),
        last_name=kw.pop("last_name", "B"),
        **kw,
    )
    if email:
        ContactEmail.objects.create(
            member=member,
            email_address=email,
            email_type="primary",
            verified=contact_verified,
        )
    return member
