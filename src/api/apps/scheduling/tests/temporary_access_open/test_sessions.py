from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from apps.scheduling.models import (
    TemporaryEventSession,
)

from .fixtures import COOKIE, LinkOpeningCase


class OpeningSessionTests(LinkOpeningCase):
    def test_reopening_with_the_same_cookie_reuses_the_session(self):
        client = APIClient()
        first = self.open(client)
        session = TemporaryEventSession.objects.get()
        self.invitation.refresh_from_db()
        opened_at = self.invitation.opened_at
        stale_seen = timezone.now() - timedelta(hours=1)
        TemporaryEventSession.objects.filter(pk=session.pk).update(last_seen_at=stale_seen)

        second = self.open(client)

        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(second.data, first.data)
        self.assertNotIn(COOKIE, second.cookies)
        self.assertEqual(TemporaryEventSession.objects.count(), 1)
        session.refresh_from_db()
        self.assertGreater(session.last_seen_at, stale_seen)
        self.assertIsNone(session.revoked_at)
        self.invitation.refresh_from_db()
        self.assertEqual(self.invitation.opened_at, opened_at)
        self.assertIn("no-store", second["Cache-Control"])

    def test_a_second_browser_gets_its_own_session(self):
        first_browser = APIClient()
        second_browser = APIClient()
        self.assertEqual(self.open(first_browser).status_code, 200)
        self.assertEqual(self.open(second_browser).status_code, 200)

        self.assertEqual(TemporaryEventSession.objects.count(), 2)
        self.assertNotEqual(self.raw_cookie(first_browser), self.raw_cookie(second_browser))
        for browser in (first_browser, second_browser):
            current = browser.get(f"/events/temp-access/session?code={self.event.code}")
            self.assertEqual(current.status_code, 200)

    def test_another_invitation_of_the_event_replaces_the_cookie(self):
        other = self.invite(self.event, "second@example.com")
        client = APIClient()
        self.open(client)
        first_cookie = self.raw_cookie(client)

        switched = self.open(client, other)

        self.assertEqual(switched.status_code, 200, switched.data)
        self.assertEqual(switched.data["email"], "second@example.com")
        self.assertEqual(switched.data["participant"]["id"], str(other.member_id))
        self.assertIn(COOKIE, switched.cookies)
        self.assertNotEqual(switched.cookies[COOKIE].value, first_cookie)
        self.assertEqual(TemporaryEventSession.objects.count(), 2)
        self.assertEqual(
            TemporaryEventSession.objects.get(
                pk=switched.cookies[COOKIE].value.split(".")[0]
            ).invitation,
            other,
        )
        current = client.get(f"/events/temp-access/session?code={self.event.code}")
        self.assertEqual(current.data["email"], "second@example.com")

    def test_a_cookie_for_another_event_is_not_reused(self):
        other_event = self.create_event("TOPEN456")
        other = self.invite(other_event, "invitee@example.com", member=self.invitation.member)
        client = APIClient()
        self.open(client)
        first_cookie = self.raw_cookie(client)

        opened = self.open(client, other)

        self.assertEqual(opened.status_code, 200, opened.data)
        self.assertEqual(opened.data["event"]["code"], "TOPEN456")
        self.assertIn(COOKIE, opened.cookies)
        self.assertNotEqual(opened.cookies[COOKIE].value, first_cookie)
        self.assertEqual(TemporaryEventSession.objects.count(), 2)
        self.assertEqual(TemporaryEventSession.objects.filter(invitation=other).count(), 1)

    def test_a_cookie_that_is_no_longer_a_live_session_is_replaced(self):
        other = self.invite(self.event, "other@example.com")
        revoked, revoked_cookie = self.mint_session(self.invitation, "revoked-secret")
        revoked.revoke()
        _expired, expired_cookie = self.mint_session(
            self.invitation,
            "expired-secret",
            expires_at=timezone.now() - timedelta(seconds=1),
        )
        live, _live_cookie = self.mint_session(self.invitation, "live-secret")
        wrong_secret_cookie = f"{live.pk}.not-the-secret"
        # Somebody else's live session is not this invitation's session.
        _foreign, foreign_cookie = self.mint_session(other, "foreign-secret")
        cases = {
            "revoked": revoked_cookie,
            "expired": expired_cookie,
            "wrong secret": wrong_secret_cookie,
            "malformed": "not-a-session",
            "another invitation": foreign_cookie,
        }

        for label, cookie_value in cases.items():
            with self.subTest(label):
                before = TemporaryEventSession.objects.count()
                client = self.client_with_cookie(cookie_value)

                opened = self.open(client)

                self.assertEqual(opened.status_code, 200, opened.data)
                self.assertIn(COOKIE, opened.cookies)
                self.assertNotEqual(opened.cookies[COOKIE].value, cookie_value)
                self.assertEqual(TemporaryEventSession.objects.count(), before + 1)
