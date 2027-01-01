from unittest.mock import patch

from django.contrib.auth import get_user_model

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant, ParticipantGroup
from apps.scheduling.tests.api_events.fixtures import RelevizApiCase


class ParticipantsTests(RelevizApiCase):
    def test_participant_join_edge_cases_and_include_hidden(self):
        code = self.create_event()
        event = Event.objects.get(code=code)
        nameless = get_user_model().objects.create_user(password="password123", is_active=True)
        self.authenticate(nameless)
        with patch.object(nameless.__class__, "display_name", return_value=""):
            response = self.client.post(f"/events/participants?code={code}", {}, format="json")
            self.assertEqual(response.status_code, 400)
        with patch.object(nameless.__class__, "display_name", return_value="x" * 101):
            response = self.client.post(f"/events/participants?code={code}", {}, format="json")
            self.assertEqual(response.status_code, 400)

        self.authenticate(self.participant)
        response = self.client.post("/events/participants", {}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.post("/events/participants?code=NOPE", {}, format="json")
        self.assertEqual(response.status_code, 404)

        self.client.post(f"/events/participants?code={code}", {}, format="json")
        participant = Participant.objects.get(member=self.participant, event=event)
        participant.participant_name = "Changed"
        participant.save(update_fields=["participant_name"])
        repeat = self.client.post(f"/events/participants?code={code}", {}, format="json")
        self.assertEqual(repeat.status_code, 200)
        participant.refresh_from_db()
        self.assertEqual(participant.participant_name, "Part Person")

        self.authenticate(self.organizer)
        self.client.delete(
            f"/events/participants/update?code={code}&participantId={self.participant.pk}"
        )
        hidden = self.client.get(f"/events/participants?code={code}")
        self.assertEqual(hidden.data["participants"], [])
        included = self.client.get(f"/events/participants?code={code}&includeHidden=true")
        self.assertEqual(len(included.data["participants"]), 1)
        organizer_join = self.client.post(f"/events/participants?code={code}", {}, format="json")
        self.assertEqual(organizer_join.status_code, 201)

    def test_participant_update_validation_and_noop(self):
        code = self.create_event()
        self.authenticate(self.participant)
        self.client.post(f"/events/participants?code={code}", {}, format="json")
        base = f"/events/participants/update?code={code}&participantId={self.participant.pk}"

        response = self.client.put(base, {"availabilityInperson": "[bad"}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.put(base, {"availabilityInperson": "not-list"}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.put(base, {"availabilityInperson": [1]}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.put(base, {"availabilityInperson": [2] * 8}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.put(base, {}, format="json")
        self.assertEqual(response.status_code, 200)
        other = create_member("missing-participant@example.com")
        response = self.client.put(
            f"/events/participants/update?code={code}&participantId={other.pk}",
            {"submitted": 1},
            format="json",
        )
        self.assertEqual(response.status_code, 404)

        self.authenticate(self.organizer)
        participant = Participant.objects.get(event__code=code, member=self.participant)
        version = participant.version
        results_revision = Event.objects.get(code=code).results_revision
        response = self.client.put(base, {"groupName": "A", "sortOrder": 3}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["participant"]["group_name"], "A")
        group_a = ParticipantGroup.objects.get(event__code=code, name="A")
        self.assertEqual(response.data["participant"]["groups"], [{"id": group_a.pk, "name": "A"}])
        self.assertFalse(response.data["participant"]["allGroups"])
        self.assertEqual(response.data["participant"]["sort_order"], 3)
        # A membership change bumps the version like a rename does.
        self.assertEqual(response.data["participant"]["version"], version + 1)
        # Repeating the same cell changes nothing.
        repeated = self.client.put(base, {"groupName": "A"}, format="json")
        self.assertEqual(repeated.status_code, 200)
        self.assertEqual(repeated.data["participant"]["version"], version + 1)
        # A multi-group cell with the ALL token.
        response = self.client.put(base, {"groupName": "all; B; a"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["participant"]["group_name"], "ALL; A; B")
        self.assertTrue(response.data["participant"]["allGroups"])
        self.assertEqual(
            [group["name"] for group in response.data["participant"]["groups"]], ["A", "B"]
        )
        self.assertEqual(response.data["participant"]["version"], version + 2)
        # Invalid cells are rejected before any write.
        response = self.client.put(base, {"groupName": "x" * 101}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["error"], "group is too long (max 100).")
        response = self.client.put(base, {"groupName": "", "sortOrder": None}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["participant"]["group_name"])
        self.assertEqual(response.data["participant"]["groups"], [])
        self.assertFalse(response.data["participant"]["allGroups"])
        self.assertIsNone(response.data["participant"]["sort_order"])
        # The emptied groups remain as rows on the event.
        self.assertEqual(
            list(ParticipantGroup.objects.filter(event__code=code).values_list("name", flat=True)),
            ["A", "B"],
        )
        participant.refresh_from_db()
        self.assertEqual(participant.version, version + 3)
        self.assertFalse(participant.all_groups)
        # Roster metadata never dirties the results.
        self.assertEqual(Event.objects.get(code=code).results_revision, results_revision)

        other = create_member("other@example.com")
        self.authenticate(self.participant)
        response = self.client.put(base, {"sortOrder": 1}, format="json")
        self.assertEqual(response.status_code, 403)
        self.authenticate(other)
        response = self.client.put(base, {"submitted": 1}, format="json")
        self.assertEqual(response.status_code, 403)
        response = self.client.delete(base)
        self.assertEqual(response.status_code, 403)
        response = self.client.delete(
            f"/events/participants/update?code={code}&participantId={other.pk}"
        )
        self.assertEqual(response.status_code, 404)
