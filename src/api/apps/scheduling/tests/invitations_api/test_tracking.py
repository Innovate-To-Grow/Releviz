from datetime import timedelta

from django.utils import timezone

from apps.scheduling.models import EventInvitation
from apps.scheduling.tests.invitations_api.fixtures import InvitationApiCase


class TrackingTests(InvitationApiCase):
    def test_public_open_tracking_is_non_enumerating_and_organizer_visible(self):
        invitation = EventInvitation.objects.create(
            event=self.event,
            email="opened@example.com",
            invited_by=self.organizer,
            last_sent_at=timezone.now(),
        )
        for payload in [
            {},
            {"code": self.event.code, "token": "not-a-uuid"},
            {"code": "WRONG", "token": str(invitation.access_token)},
        ]:
            response = self.client.post(
                "/events/invitations/open",
                payload,
                format="json",
            )
            self.assertEqual(response.status_code, 204)
            self.assertIn("no-store", response["Cache-Control"])
        invitation.refresh_from_db()
        self.assertIsNone(invitation.opened_at)

        opened = self.client.post(
            "/events/invitations/open",
            {
                "code": self.event.code,
                "token": str(invitation.access_token),
            },
            format="json",
        )
        self.assertEqual(opened.status_code, 204)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.OPENED)
        self.assertIsNotNone(invitation.opened_at)

        self.authenticate(self.organizer)
        listed = self.client.get(self.invitation_url())
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(
            listed.data["invitations"][0],
            {
                "id": invitation.pk,
                "email": "opened@example.com",
                "memberId": None,
                "status": "opened",
                "statusLabel": "Opened",
                "firstSentAt": None,
                "lastSentAt": invitation.last_sent_at.isoformat(),
                "reminderSentAt": None,
                "acceptedAt": None,
                "openedAt": invitation.opened_at.isoformat(),
                "joinedAt": None,
                "draftSavedAt": None,
                "submittedAt": None,
                "awaitingReminder": True,
                "customMessage": "",
            },
        )

    def test_event_creation_includes_deadline_and_validates_reminders(self):
        self.authenticate(self.organizer)
        future_deadline = timezone.now() + timedelta(days=2)
        response = self.client.post(
            "/events",
            {
                "name": "Timed",
                "responseDeadline": future_deadline.isoformat(),
                "remindersEnabled": False,
                "reminderHoursBefore": "12",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["event"]["reminderHoursBefore"], 12)
        self.assertFalse(response.data["event"]["remindersEnabled"])
        self.assertIsNotNone(response.data["event"]["responseDeadline"])

        aware = self.client.post(
            "/events",
            {
                "name": "Aware deadline",
                "responseDeadline": (timezone.now() + timedelta(days=3)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(aware.status_code, 201)

        invalid_payloads = [
            ({"name": "Bad", "responseDeadline": "not-date"}, "responseDeadline"),
            ({"name": "Bad", "remindersEnabled": "yes"}, "remindersEnabled"),
            ({"name": "Bad", "reminderHoursBefore": "soon"}, "reminderHoursBefore"),
            ({"name": "Bad", "reminderHoursBefore": 721}, "between 0 and 720"),
        ]
        for payload, message in invalid_payloads:
            with self.subTest(message=message):
                response = self.client.post("/events", payload, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertIn(message, response.data["error"])
