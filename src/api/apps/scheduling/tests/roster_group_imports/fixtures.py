"""Group cells through the roster import and the participant update endpoint."""

import uuid

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, Participant, UserEvent

GROUP_TOO_LONG = "group is too long (max 100)."


TOO_MANY_GROUPS = "group may list at most 100 names."


LONG_TOKEN = "x" * 101

# Thirty short names whose joined cell is far longer than one name may be.
MANY_NAMES = "; ".join(f"g{index:03d}" for index in range(1, 31))


HUNDRED_NAMES = [f"n{index:03d}" for index in range(1, 101)]


def group_names(participant) -> list[str]:
    return list(participant.groups.values_list("name", flat=True))


def event_group_names(event) -> list[str]:
    return list(event.participant_groups.values_list("name", flat=True))


class RosterGroupImportTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("owner@example.com", "Event", "Owner")
        self.event = Event.objects.create(
            code="GROUPS01",
            name="Grouped event",
            organizer=self.organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        UserEvent.objects.create(member=self.organizer, event=self.event, role="organizer")
        self.authenticate(self.organizer)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def paste(self, content):
        response = self.client.post(
            f"/events/roster-imports?code={self.event.code}",
            {"sourceType": "paste", "pastedText": content},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return response

    def rows(self, import_id):
        response = self.client.get(
            f"/events/roster-imports/{import_id}/rows?code={self.event.code}"
        )
        self.assertEqual(response.status_code, 200, response.data)
        return response.data["rows"]

    def update(self, import_id, payload):
        return self.client.put(
            f"/events/roster-imports/{import_id}?code={self.event.code}",
            payload,
            format="json",
        )

    def commit(self, import_id, *, mode="merge", confirmation=None):
        payload = {"mode": mode, "idempotencyKey": str(uuid.uuid4())}
        if confirmation is not None:
            payload["confirmationCode"] = confirmation
        return self.client.post(
            f"/events/roster-imports/{import_id}/commit?code={self.event.code}",
            payload,
            format="json",
        )

    def import_rows(self, content, *, mode="merge", confirmation=None):
        """Paste, commit, and return the commit response."""

        preview = self.paste(content)
        committed = self.commit(preview.data["import"]["id"], mode=mode, confirmation=confirmation)
        self.assertEqual(committed.status_code, 201, committed.data)
        return committed

    def participant(self, email) -> Participant:
        return Participant.objects.get(event=self.event, member__email=email)


class ParticipantUpdateGroupCase(RosterGroupImportTestCase):
    def setUp(self):
        super().setUp()
        self.import_rows("name\temail\nTemp\ttemp@example.com\n")
        self.event.refresh_from_db()
        self.temporary = self.participant("temp@example.com")
        self.assertEqual(self.temporary.member.access_level, "temporary")
        self.assertEqual(self.temporary.version, 1)
        self.initial_revision = self.event.results_revision

    def put(self, payload, *, participant=None):
        participant = participant or self.temporary
        return self.client.put(
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={participant.member_id}",
            payload,
            format="json",
        )

    def assert_results_revision_unchanged(self):
        self.event.refresh_from_db()
        self.assertEqual(self.event.results_revision, self.initial_revision)

    def assert_membership_untouched(self):
        self.temporary.refresh_from_db()
        self.assertEqual(self.temporary.version, 1)
        self.assertEqual(self.temporary.participant_name, "Temp")
        self.assertFalse(self.temporary.all_groups)
        self.assertEqual(group_names(self.temporary), [])
        self.assertEqual(
            Participant.groups.through.objects.filter(participant_id=self.temporary.pk).count(),
            0,
        )
        self.assertEqual(event_group_names(self.event), [])
