import hashlib
from datetime import timedelta

from django.core import mail
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.models import EmailAuthChallenge
from apps.scheduling.models import (
    EventInvitation,
    Participant,
    TemporaryEventSession,
)

from .fixtures import COOKIE, OPEN_URL, LinkOpeningCase


class InvitationOpeningTests(LinkOpeningCase):
    @override_settings(TEMP_EVENT_COOKIE_SECURE=True)
    def test_opening_the_link_returns_the_schedule_and_sets_the_event_scoped_cookie(self):
        client = APIClient()
        opened = client.post(
            OPEN_URL,
            self.payload(),
            format="json",
            HTTP_USER_AGENT="Open Test Browser",
            REMOTE_ADDR="203.0.113.7",
        )

        self.assertEqual(opened.status_code, 200, opened.data)
        self.assertEqual(opened.data["event"]["code"], self.event.code)
        self.assertEqual(opened.data["participant"]["id"], str(self.invitation.member_id))
        self.assertEqual(opened.data["email"], "invitee@example.com")
        self.assertIs(opened.data["canViewResults"], False)
        session = TemporaryEventSession.objects.get()
        self.assertEqual(opened.data["sessionExpiresAt"], session.expires_at.isoformat())
        self.assertEqual(session.invitation, self.invitation)
        self.assertEqual(session.member_id, self.invitation.member_id)
        self.assertEqual(session.participant.event, self.event)
        self.assertEqual(session.ip_address, "203.0.113.7")
        self.assertEqual(session.user_agent, "Open Test Browser")
        self.assertGreater(session.expires_at, timezone.now() + timedelta(days=6))

        cookie = opened.cookies[COOKIE]
        self.assertTrue(cookie["httponly"])
        self.assertTrue(cookie["secure"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertEqual(cookie["path"], "/events/temp-access/")
        session_id, raw_secret = cookie.value.split(".", 1)
        self.assertEqual(session_id, str(session.pk))
        self.assertEqual(session.secret_hash, hashlib.sha256(raw_secret.encode()).hexdigest())
        self.assertNotEqual(session.secret_hash, raw_secret)
        self.assertIn("no-store", opened["Cache-Control"])
        self.assertIn("private", opened["Cache-Control"])

        # The cookie alone now reads and edits the schedule.
        current = client.get(f"/events/temp-access/session?code={self.event.code}")
        self.assertEqual(current.status_code, 200)
        self.assertEqual(current.data["participant"]["id"], opened.data["participant"]["id"])

    def test_opening_never_sends_email_or_issues_a_challenge(self):
        self.assertEqual(self.open().status_code, 200)

        self.assertEqual(len(mail.outbox), 0)
        self.assertFalse(EmailAuthChallenge.objects.exists())

    def test_opening_records_the_open_without_accepting_or_joining(self):
        roster_url = f"/events/roster?code={self.event.code}"
        before = self.organizer_client.get(roster_url).data["participants"][0]
        self.assertEqual(before["invitationStatus"], "sent")
        self.assertTrue(before["canOrganizerEditEmail"])

        client = APIClient()
        self.assertEqual(self.open(client).status_code, 200)

        self.invitation.refresh_from_db()
        self.assertEqual(self.invitation.status, EventInvitation.Status.OPENED)
        self.assertIsNotNone(self.invitation.opened_at)
        self.assertIsNone(self.invitation.accepted_at)
        self.assertIsNone(self.invitation.joined_at)
        self.assertIsNone(self.invitation.draft_saved_at)
        self.assertIsNone(self.invitation.submitted_at)
        after = self.organizer_client.get(roster_url).data["participants"][0]
        self.assertEqual(after["invitationStatus"], "sent")
        # Opening the link is signing in with it: the address is locked from here on.
        self.assertFalse(after["canOrganizerEditEmail"])

        participant = Participant.objects.get(event=self.event, member=self.invitation.member)
        saved = client.put(
            f"/events/temp-access/participant?code={self.event.code}",
            {
                "availabilityInperson": [1, 0],
                "submitted": 0,
                "expectedVersion": participant.version,
            },
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(saved.status_code, 200, saved.data)

        # The invitee's own save is what accepts and joins.
        self.invitation.refresh_from_db()
        self.assertEqual(self.invitation.status, EventInvitation.Status.DRAFT_SAVED)
        self.assertIsNotNone(self.invitation.accepted_at)
        self.assertIsNotNone(self.invitation.joined_at)
        accepted = self.organizer_client.get(roster_url).data["participants"][0]
        self.assertEqual(accepted["invitationStatus"], "accepted")
