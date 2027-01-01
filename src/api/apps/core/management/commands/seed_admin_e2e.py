"""Seed deterministic records for browser-driven Django admin E2E tests."""

import os

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.core.management.fixtures.accounts import SampleAccountsMixin
from apps.core.management.fixtures.events import SampleEventMixin

DEFAULT_EMAIL = "admin-e2e@example.com"
DEFAULT_PASSWORD = "admin-e2e-password"
DEFAULT_NONSTAFF_EMAIL = "admin-e2e-nonstaff@example.com"
DEFAULT_ACTION_EMAIL = "action-e2e@example.com"
DEFAULT_FIRST_NAME = "Admin"
DEFAULT_LAST_NAME = "E2E"


class Command(SampleAccountsMixin, SampleEventMixin, BaseCommand):
    help = "Create deterministic admin E2E credentials and sample admin data."

    def add_arguments(self, parser):
        parser.add_argument(
            "--yes", action="store_true", help="Confirm that this mutating E2E seed may run."
        )
        parser.add_argument("--email", default=os.environ.get("ADMIN_E2E_EMAIL", DEFAULT_EMAIL))
        parser.add_argument(
            "--password", default=os.environ.get("ADMIN_E2E_PASSWORD", DEFAULT_PASSWORD)
        )
        parser.add_argument(
            "--nonstaff-email",
            default=os.environ.get("ADMIN_E2E_NONSTAFF_EMAIL", DEFAULT_NONSTAFF_EMAIL),
        )
        parser.add_argument(
            "--action-email", default=os.environ.get("ADMIN_E2E_ACTION_EMAIL", DEFAULT_ACTION_EMAIL)
        )
        parser.add_argument("--first-name", default=DEFAULT_FIRST_NAME)
        parser.add_argument("--last-name", default=DEFAULT_LAST_NAME)

    def handle(self, *args, **options):
        if not options["yes"]:
            raise CommandError("Refusing to mutate the database without --yes.")

        settings_module = os.environ.get("DJANGO_SETTINGS_MODULE", "")
        if settings_module.endswith(".production"):
            raise CommandError("Refusing to seed admin E2E data with production settings.")

        email = options["email"].strip().lower()
        password = options["password"]
        nonstaff_email = options["nonstaff_email"].strip().lower()
        action_email = options["action_email"].strip().lower()
        first_name = options["first_name"].strip() or DEFAULT_FIRST_NAME
        last_name = options["last_name"].strip() or DEFAULT_LAST_NAME

        if not email or not password or not nonstaff_email or not action_email:
            raise CommandError(
                "--email, --password, --nonstaff-email, and --action-email are required."
            )

        with transaction.atomic():
            member = self._upsert_admin_member(email, password, first_name, last_name)
            nonstaff_member = self._upsert_nonstaff_member(nonstaff_email, password)
            self._upsert_action_contact_email(action_email)
            event = self._reset_sample_event(member)
            self._upsert_sample_participant(event, nonstaff_member)

        self.stdout.write(
            self.style.SUCCESS(
                "Seeded admin E2E data: "
                f"email={email}, member={member.pk}, event={event.name} ({event.code})"
            )
        )
