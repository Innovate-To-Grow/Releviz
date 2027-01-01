import uuid
from types import SimpleNamespace
from unittest.mock import patch

from django.core import mail
from django.test import override_settings
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.models import Event
from apps.scheduling.services.invitations import EventEmailRequestError, send_roster_invitations
from apps.scheduling.tests.invitations_roster.fixtures import RosterInvitationApiCase
from apps.scheduling.views import RosterInvitationsView


class ValidationTests(RosterInvitationApiCase):
    def test_endpoint_validates_payloads_and_guards_actor_and_lifecycle(self):
        request = SimpleNamespace(user=self.organizer)
        self.assertEqual(
            RosterInvitationsView().get_auth_rate_identity(request),
            str(self.organizer.pk),
        )
        ada = self.add_person("Ada", "ada@example.com")

        self.assertEqual(
            self.client.post("/events/roster/invitations", {}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                "/events/roster/invitations?code=MISSING", {}, format="json"
            ).status_code,
            404,
        )
        key = str(uuid.uuid4())
        for payload, message in [
            ({"idempotencyKey": key}, "Provide participantIds or filter."),
            (
                {"participantIds": [], "idempotencyKey": key},
                "participantIds must be a non-empty array.",
            ),
            (
                {"participantIds": str(ada.pk), "idempotencyKey": key},
                "participantIds must be a non-empty array.",
            ),
            (
                {"participantIds": [ada.pk], "resend": "yes", "idempotencyKey": key},
                "resend must be a boolean.",
            ),
            ({"participantIds": [ada.pk]}, "idempotencyKey must be a UUID"),
            (
                {"participantIds": [ada.pk], "idempotencyKey": "not-a-uuid"},
                "idempotencyKey must be a UUID",
            ),
            (
                {"participantIds": ["not-an-identity"], "idempotencyKey": key},
                "A participant id is invalid.",
            ),
        ]:
            with self.subTest(payload=payload):
                response = self.client.post(self.send_url(), payload, format="json")
                self.assertEqual(response.status_code, 400, response.data)
                self.assertEqual(response.data["error"], message)

        with patch("apps.scheduling.services.roster_queries.selectors.MAX_ROSTER_ROWS", 1):
            too_many = self.send([ada.pk, str(ada.member_id)])
        self.assertEqual(too_many.status_code, 400)
        self.assertEqual(too_many.data["error"], "participantIds may contain at most 1 entries.")

        with patch(
            "apps.scheduling.endpoints.roster.invitations.send_roster_invitations",
            side_effect=ValueError("invalid participant identifier"),
        ):
            invalid_value = self.send([ada.pk])
        self.assertEqual(invalid_value.status_code, 400)
        self.assertEqual(invalid_value.data["error"], "A participant id is invalid.")

        self.authenticate(self.outsider)
        forbidden = self.send([ada.pk])
        self.assertEqual(forbidden.status_code, 403)
        self.assertEqual(forbidden.data["error"], "Only the organizer can manage participants")
        self.authenticate(self.organizer)

        self.event.status = Event.Status.CLOSED
        self.event.closed_at = timezone.now()
        self.event.save(update_fields=["status", "closed_at", "updated_at"])
        closed = self.send([ada.pk])
        self.assertEqual(closed.status_code, 409)
        self.assertEqual(closed.data["error"], "Responses cannot change while the event is closed.")

        self.assertFalse(EmailDeliveryRequest.objects.filter(event=self.event).exists())
        self.assertFalse(EmailDeliveryJob.objects.exists())
        self.assertEqual(len(mail.outbox), 0)

    def test_service_rejects_non_organizers_locked_events_and_oversized_selections(self):
        ada = self.add_person("Ada", "ada@example.com")

        with self.assertRaisesMessage(
            EventEmailRequestError, "Only the organizer can manage invitations."
        ) as denied:
            send_roster_invitations(
                event=self.event,
                organizer=self.outsider,
                participant_ids=[ada.pk],
                resend=False,
                idempotency_key=uuid.uuid4(),
            )
        self.assertEqual(denied.exception.status_code, 403)

        with (
            override_settings(ROSTER_IMPORT_MAX_ROWS=1),
            self.assertRaisesMessage(
                EventEmailRequestError, "participantIds may contain at most 1 entries."
            ) as capped,
        ):
            send_roster_invitations(
                event=self.event,
                organizer=self.organizer,
                participant_ids=[ada.pk, str(ada.member_id)],
                resend=False,
                idempotency_key=uuid.uuid4(),
            )
        self.assertEqual(capped.exception.status_code, 400)

        self.event.status = Event.Status.CLOSED
        self.event.closed_at = timezone.now()
        self.event.save(update_fields=["status", "closed_at", "updated_at"])
        with self.assertRaisesMessage(
            EventEmailRequestError, "Responses cannot change while the event is closed."
        ) as locked:
            send_roster_invitations(
                event=self.event,
                organizer=self.organizer,
                participant_ids=[ada.pk],
                resend=False,
                idempotency_key=uuid.uuid4(),
            )
        self.assertEqual(locked.exception.status_code, 409)
        self.assertFalse(EmailDeliveryRequest.objects.exists())
        self.assertFalse(EmailDeliveryJob.objects.exists())
