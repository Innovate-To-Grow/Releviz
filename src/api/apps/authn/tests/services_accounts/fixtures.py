"""Account with a verified primary email."""

from apps.authn.models import ContactEmail, Member


def _member(email="primary@example.com", **kwargs):
    member = Member.objects.create_user(
        password="StrongPass123!",
        first_name=kwargs.pop("first_name", "First"),
        last_name=kwargs.pop("last_name", "Last"),
        is_active=kwargs.pop("is_active", True),
        **kwargs,
    )
    ContactEmail.objects.create(
        member=member, email_address=email, email_type="primary", verified=True
    )
    return member
