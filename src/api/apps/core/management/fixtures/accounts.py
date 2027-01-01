from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import CommandError

from apps.authn.models import ContactEmail


class SampleAccountsMixin:
    def _upsert_admin_member(self, email, password, first_name, last_name):
        Member = get_user_model()
        contact = (
            ContactEmail.objects.select_related("member")
            .filter(email_address__iexact=email)
            .first()
        )
        member = contact.member if contact else None
        candidate = member or Member(first_name=first_name, last_name=last_name)
        try:
            validate_password(password, user=candidate)
        except ValidationError as exc:
            raise CommandError(
                f"Refusing weak E2E admin password: {'; '.join(exc.messages)}"
            ) from exc

        if member is None:
            member = Member.objects.create_user(
                password=password,
                first_name=first_name,
                last_name=last_name,
                is_active=True,
                is_staff=True,
                is_superuser=True,
            )
        else:
            member.first_name = first_name
            member.last_name = last_name
            member.is_active = True
            member.is_staff = True
            member.is_superuser = True
            member.set_password(password)
            member.save(
                update_fields=[
                    "first_name",
                    "last_name",
                    "is_active",
                    "is_staff",
                    "is_superuser",
                    "password",
                ]
            )

        ContactEmail.objects.update_or_create(
            email_address=email,
            defaults={
                "member": member,
                "email_type": "primary",
                "verified": True,
                "subscribe": True,
            },
        )
        return member

    def _upsert_nonstaff_member(self, email, password):
        Member = get_user_model()
        contact = (
            ContactEmail.objects.select_related("member")
            .filter(email_address__iexact=email)
            .first()
        )
        member = contact.member if contact else None
        candidate = member or Member(first_name="Nonstaff", last_name="E2E")
        try:
            validate_password(password, user=candidate)
        except ValidationError as exc:
            raise CommandError(
                f"Refusing weak E2E nonstaff password: {'; '.join(exc.messages)}"
            ) from exc

        if member is None:
            member = Member.objects.create_user(
                password=password,
                first_name="Nonstaff",
                last_name="E2E",
                is_active=True,
                is_staff=False,
                is_superuser=False,
            )
        else:
            member.first_name = "Nonstaff"
            member.last_name = "E2E"
            member.is_active = True
            member.is_staff = False
            member.is_superuser = False
            member.set_password(password)
            member.save(
                update_fields=[
                    "first_name",
                    "last_name",
                    "is_active",
                    "is_staff",
                    "is_superuser",
                    "password",
                ]
            )

        ContactEmail.objects.update_or_create(
            email_address=email,
            defaults={
                "member": member,
                "email_type": "primary",
                "verified": True,
                "subscribe": True,
            },
        )
        return member

    def _upsert_action_contact_email(self, email):
        contact, _ = ContactEmail.objects.update_or_create(
            email_address=email,
            defaults={
                "member": None,
                "email_type": "other",
                "verified": False,
                "subscribe": True,
            },
        )
        return contact
