from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventInvitation, Participant, UserEvent, Weight
from apps.scheduling.services.slots.availability import (
    default_availability,
    starting_availability_value,
    validate_availability,
)
from apps.scheduling.tests.api_events.fixtures import RelevizApiCase


class WeightsAndModelsTests(RelevizApiCase):
    def test_unhide_and_weight_validation_errors(self):
        code = self.create_event()
        self.authenticate(self.participant)
        self.client.post(f"/events/participants?code={code}", {}, format="json")

        self.authenticate(self.participant)
        response = self.client.put(
            f"/events/participants/update/unhide?code={code}&participantId={self.participant.pk}"
        )
        self.assertEqual(response.status_code, 403)

        self.authenticate(self.organizer)
        other = create_member("other-unhide@example.com")
        missing = self.client.put(
            f"/events/participants/update/unhide?code={code}&participantId={other.pk}"
        )
        self.assertEqual(missing.status_code, 404)

        self.authenticate(self.participant)
        self.assertEqual(self.client.get(f"/events/weights?code={code}").status_code, 403)

        self.authenticate(self.organizer)
        self.assertEqual(
            self.client.put("/events/weights", {"weights": []}, format="json").status_code,
            405,
        )
        self.assertEqual(
            self.client.put(
                "/events/weights?code=NOPE", {"weights": []}, format="json"
            ).status_code,
            405,
        )
        for payload in [
            {"weights": "bad"},
            {"weights": [{"weight": 0.5, "included": 1}]},
            {"weights": [{"participantId": str(self.participant.pk), "weight": "bad"}]},
            {"weights": [{"participantId": str(self.participant.pk), "weight": -0.1}]},
            {"weights": [{"participantId": str(self.participant.pk), "included": 2}]},
            {"weights": [{"participantId": "missing", "weight": 0.5, "included": 1}]},
        ]:
            with self.subTest(payload=payload):
                response = self.client.put(f"/events/weights?code={code}", payload, format="json")
                self.assertEqual(response.status_code, 405)

        participant = Participant.objects.get(event__code=code, member=self.participant)
        response = self.client.patch(
            f"/events/roster/{participant.pk}?code={code}",
            {
                "expectedVersion": participant.version,
                "weight": 0.75,
                "included": False,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        response = self.client.get(f"/events/weights?code={code}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["weights"][0]["included"], 0)

        dashboard = self.client.get("/dashboard/events")
        self.assertEqual([event["code"] for event in dashboard.data["organized"]], [code])

    def test_model_strings_and_schedule_helpers(self):
        code = self.create_event()
        event = Event.objects.get(code=code)
        self.authenticate(self.participant)
        participant_response = self.client.post(
            f"/events/participants?code={code}", {}, format="json"
        )
        participant = Participant.objects.get(member=self.participant, event=event)
        UserEvent.objects.get_or_create(member=self.participant, event=event, role="participant")

        self.assertIn(code, str(event))
        self.assertIn(code, str(participant))
        self.assertIn(code, str(UserEvent.objects.get(member=self.participant, event=event)))
        weight = Weight.objects.create(event=event, participant=participant, weight=0.25)
        self.assertIn("0.25", str(weight))
        invitation = EventInvitation.objects.create(
            event=event,
            email="model-string@example.com",
            invited_by=self.organizer,
        )
        self.assertIn("model-string@example.com", str(invitation))
        self.assertEqual(starting_availability_value(event), 1)
        self.assertEqual(default_availability(event), [1] * 8)
        event.starting_availability = "busy"
        self.assertEqual(starting_availability_value(event), 0)
        self.assertEqual(default_availability(event), [0] * 8)
        event.starting_availability = "available"
        self.assertEqual(
            validate_availability({"bad": 1}, event, "x"),
            "Invalid x: must be an array",
        )
        self.assertIsNone(
            validate_availability(
                participant_response.data["participant"]["availabilityInperson"],
                event,
                "x",
            )
        )
