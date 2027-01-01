import uuid

from rest_framework.test import APIClient

from apps.authn.models import Member
from apps.scheduling.models import (
    EventInvitation,
    TemporaryEventSession,
)

from .fixtures import COOKIE, INACTIVE_BODY, OPEN_URL, LinkOpeningCase


class InactiveInvitationTests(LinkOpeningCase):
    def test_every_inactive_link_gets_the_same_404_and_sets_nothing(self):
        upgraded = self.invite(self.event, "upgraded@example.com")
        Member.objects.filter(pk=upgraded.member_id).update(access_level="full")
        deactivated = self.invite(self.event, "deactivated@example.com")
        Member.objects.filter(pk=deactivated.member_id).update(is_active=False)
        unsent = self.invite(self.event, "unsent@example.com", sent=False)
        orphaned = self.invite(self.event, "orphaned@example.com", participant=False)
        memberless = self.invite(self.event, "memberless@example.com")
        EventInvitation.objects.filter(pk=memberless.pk).update(member=None)
        other_event = self.create_event("TOPEN789")
        cases = {
            "unknown event": {**self.payload(), "code": "NOSUCH99"},
            "another event's code": {**self.payload(), "code": other_event.code},
            "missing event": {"invitationToken": str(self.invitation.access_token)},
            "malformed token": {**self.payload(), "invitationToken": "not-a-uuid"},
            "unknown token": {**self.payload(), "invitationToken": str(uuid.uuid4())},
            "missing token": {"code": self.event.code},
            "empty body": {},
            "invitation never sent": self.payload(unsent),
            "member upgraded to full": self.payload(upgraded),
            "inactive member": self.payload(deactivated),
            "participant missing": self.payload(orphaned),
            "invitation without a member": self.payload(memberless),
        }

        for label, body in cases.items():
            with self.subTest(label):
                client = APIClient()
                response = client.post(OPEN_URL, body, format="json")

                self.assertEqual(response.status_code, 404)
                self.assertEqual(response.data, INACTIVE_BODY)
                self.assertNotIn(COOKIE, response.cookies)
                self.assertIn("no-store", response["Cache-Control"])
        self.assertFalse(TemporaryEventSession.objects.exists())
        for invitation in (unsent, upgraded, deactivated, orphaned, memberless, self.invitation):
            invitation.refresh_from_db()
            self.assertIsNone(invitation.opened_at)
            self.assertEqual(invitation.status, EventInvitation.Status.INVITED)

    def test_a_link_that_stopped_working_is_refused_even_with_its_old_cookie(self):
        client = APIClient()
        self.assertEqual(self.open(client).status_code, 200)
        Member.objects.filter(pk=self.invitation.member_id).update(access_level="full")

        refused = self.open(client)

        self.assertEqual(refused.status_code, 404)
        self.assertEqual(refused.data, INACTIVE_BODY)
        self.assertEqual(TemporaryEventSession.objects.count(), 1)

    def test_a_rejected_open_is_logged_without_the_token(self):
        token = str(uuid.uuid4())
        with self.assertLogs("releviz.security", level="WARNING") as logs:
            response = APIClient().post(
                OPEN_URL,
                {"code": self.event.code, "invitationToken": token},
                format="json",
                REMOTE_ADDR="203.0.113.9",
            )

        self.assertEqual(response.status_code, 404)
        record = logs.records[-1]
        self.assertEqual(record.getMessage(), "temporary_access_open_rejected")
        self.assertEqual(record.auth_scope, "temp_access_open")
        self.assertEqual(record.ip_address, "203.0.113.9")
        self.assertNotIn(token, str(record.auth_key))

    def test_a_new_session_is_logged_as_issued(self):
        with self.assertLogs("releviz.security", level="INFO") as logs:
            self.assertEqual(self.open().status_code, 200)

        record = next(
            record
            for record in logs.records
            if record.getMessage() == "temporary_event_session_issued"
        )
        self.assertEqual(record.invitation_id, str(self.invitation.pk))
        self.assertEqual(record.temporary_session_id, str(TemporaryEventSession.objects.get().pk))
