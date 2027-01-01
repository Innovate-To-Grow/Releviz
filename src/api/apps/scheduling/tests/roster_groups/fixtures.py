"""Participant groups: the group endpoints, the cell grammar, stats, and edits."""

import uuid

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, Participant, UserEvent, Weight
from apps.scheduling.services.roster_groups import ensure_groups

MEMBERSHIPS = Participant.groups.through


TOO_MANY_GROUPS = "group may list at most 100 names."


def _shared_included(count, included):
    # Everyone counts as included unless a test says otherwise; an empty
    # group has nobody to share the flag.
    if included is not None:
        return included
    return True if count else None


def group_entry(group, count, weight, included=None):
    return {
        "id": group.pk,
        "name": group.name,
        "count": count,
        "weight": weight,
        "included": _shared_included(count, included),
    }


def ungrouped_entry(count, weight, included=None):
    return {
        "id": None,
        "name": "",
        "count": count,
        "weight": weight,
        "included": _shared_included(count, included),
    }


class RosterGroupTestCase(TestCase):
    """Shared fixtures: an organizer, an outsider, and a two-slot event."""

    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("owner@example.com", "Event", "Owner")
        self.outsider = create_member("outsider@example.com", "Other", "Person")
        self.event = self.create_event("GROUPS01", "Grouped event")
        self.participant_counter = 0
        self.authenticate(self.organizer)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def create_event(self, code, name, *, organizer=None):
        organizer = organizer or self.organizer
        event = Event.objects.create(
            code=code,
            name=name,
            organizer=organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        UserEvent.objects.create(member=organizer, event=event, role="organizer")
        return event

    def add_participant(
        self,
        name,
        *,
        event=None,
        groups=(),
        all_groups=False,
        weight=None,
        included=True,
    ):
        event = event or self.event
        self.participant_counter += 1
        member = create_member(f"{name.lower()}-{self.participant_counter}@example.com", name)
        participant = Participant.objects.create(
            event=event,
            member=member,
            participant_name=name,
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
            all_groups=all_groups,
            sort_order=self.participant_counter,
        )
        if groups:
            participant.groups.set(ensure_groups(event=event, names=groups))
        if weight is not None:
            Weight.objects.create(
                event=event, participant=participant, weight=weight, included=included
            )
        return participant

    def group_names(self, participant):
        return sorted(participant.groups.values_list("name", flat=True))

    def versions(self, *participants):
        for participant in participants:
            participant.refresh_from_db()
        return tuple(participant.version for participant in participants)

    def groups_url(self, *, event=None, code=None):
        code = code if code is not None else (event or self.event).code
        return f"/events/roster/groups?code={code}"

    def group_url(self, group_id, *, event=None, code=None):
        code = code if code is not None else (event or self.event).code
        return f"/events/roster/groups/{group_id}?code={code}"

    def roster(self, query=""):
        response = self.client.get(f"/events/roster?code={self.event.code}&{query}")
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def roster_names(self, query=""):
        return [row["name"] for row in self.roster(query)["participants"]]

    def patch_participant(self, participant, payload):
        participant.refresh_from_db()
        return self.client.patch(
            f"/events/roster/{participant.pk}?code={self.event.code}",
            {"expectedVersion": participant.version, **payload},
            format="json",
        )

    def bulk(self, selector, updates):
        return self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {**selector, "updates": updates, "idempotencyKey": str(uuid.uuid4())},
            format="json",
        )

    def bulk_queries(self, participants, updates):
        """Run a bulk edit that must change everyone; returns the captured queries."""

        ids = [participant.pk for participant in participants]
        with CaptureQueriesContext(connection) as captured:
            response = self.bulk({"participantIds": ids}, updates)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["updatedCount"], len(participants))
        return captured.captured_queries
