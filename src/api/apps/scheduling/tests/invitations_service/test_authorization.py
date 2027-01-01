import uuid

from django.test import override_settings
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventInvitation
from apps.scheduling.services.invitations import (
    EventEmailRequestError,
    enqueue_manual_reminders,
    upsert_and_send_invitations,
)
from apps.scheduling.tests.invitations_service.fixtures import InvitationServiceCase


class AuthorizationTests(InvitationServiceCase):
    def test_service_authorization_caps_and_lifecycle_are_enforced(self):
        other = create_member("other@example.com")
        with self.assertRaisesMessage(EventEmailRequestError, "Only the organizer"):
            upsert_and_send_invitations(
                event=self.event,
                emails=["new@example.com"],
                invited_by=other,
                idempotency_key=uuid.uuid4(),
            )
        with self.assertRaisesMessage(EventEmailRequestError, "Only the organizer"):
            enqueue_manual_reminders(
                event=self.event,
                requested_by=other,
                idempotency_key=uuid.uuid4(),
            )

        EventInvitation.objects.create(
            event=self.event,
            email="existing@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        with override_settings(INVITATION_MAX_EVENT_RECIPIENTS=1):
            with self.assertRaisesMessage(EventEmailRequestError, "at most 1"):
                upsert_and_send_invitations(
                    event=self.event,
                    emails=["new@example.com"],
                    invited_by=self.organizer,
                    idempotency_key=uuid.uuid4(),
                )

        EventInvitation.objects.create(
            event=self.event,
            email="second@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        with override_settings(REMINDER_MAX_RECIPIENTS=1):
            with self.assertRaisesMessage(EventEmailRequestError, "at most 1"):
                enqueue_manual_reminders(
                    event=self.event,
                    requested_by=self.organizer,
                    idempotency_key=uuid.uuid4(),
                )

        self.event.status = Event.Status.FINALIZED
        self.event.save(update_fields=["status", "updated_at"])
        with self.assertRaisesMessage(EventEmailRequestError, "cannot change"):
            upsert_and_send_invitations(
                event=self.event,
                emails=["locked@example.com"],
                invited_by=self.organizer,
                idempotency_key=uuid.uuid4(),
            )
        with self.assertRaisesMessage(EventEmailRequestError, "cannot change"):
            enqueue_manual_reminders(
                event=self.event,
                requested_by=self.organizer,
                idempotency_key=uuid.uuid4(),
            )
