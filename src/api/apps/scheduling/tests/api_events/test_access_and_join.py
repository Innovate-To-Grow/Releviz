from apps.scheduling.models import Event, Participant
from apps.scheduling.tests.api_events.fixtures import RelevizApiCase


class AccessAndJoinTests(RelevizApiCase):
    def test_missing_auth_returns_401(self):
        res = self.client.get("/dashboard/events")
        self.assertEqual(res.status_code, 401)

    def test_create_event_uses_authenticated_user_as_organizer(self):
        code = self.create_event()
        res = self.client.get(f"/events?code={code}")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["event"]["organizerUserId"], str(self.organizer.pk))

    def test_participants_start_available_by_default_and_busy_when_the_organizer_asks(self):
        code = self.create_event()
        res = self.client.get(f"/events?code={code}")
        self.assertEqual(res.data["event"]["startingAvailability"], "available")

        self.authenticate(self.participant)
        joined = self.client.post(f"/events/participants?code={code}", {}, format="json")
        self.assertEqual(joined.status_code, 201)
        self.assertEqual(joined.data["participant"]["availabilityInperson"], [1] * 8)
        self.assertEqual(joined.data["participant"]["availabilityVirtual"], [1] * 8)

        busy_code = self.create_event(startingAvailability="busy")
        res = self.client.get(f"/events?code={busy_code}")
        self.assertEqual(res.data["event"]["startingAvailability"], "busy")
        self.assertEqual(Event.objects.get(code=busy_code).starting_availability, "busy")

        self.authenticate(self.participant)
        joined = self.client.post(f"/events/participants?code={busy_code}", {}, format="json")
        self.assertEqual(joined.status_code, 201)
        self.assertEqual(joined.data["participant"]["availabilityInperson"], [0] * 8)
        self.assertEqual(joined.data["participant"]["availabilityVirtual"], [0] * 8)

        self.authenticate(self.organizer)
        for invalid in ["green", "", None, 1]:
            with self.subTest(startingAvailability=invalid):
                res = self.client.post(
                    "/events",
                    {"name": "Invalid start", "startingAvailability": invalid},
                    format="json",
                )
                if invalid in ("", None):
                    # Blank values fall back to the product default instead of failing.
                    self.assertEqual(res.status_code, 201)
                    self.assertEqual(res.data["event"]["startingAvailability"], "available")
                else:
                    self.assertEqual(res.status_code, 400)
                    self.assertEqual(
                        res.data["error"],
                        "startingAvailability must be 'available' or 'busy'",
                    )

    def test_participant_can_join_submit_and_see_dashboard(self):
        code = self.create_event()

        self.authenticate(self.participant)
        res = self.client.post(f"/events/participants?code={code}", {}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["participant"]["id"], str(self.participant.pk))

        schedule = [1, 0, 1, 0, 1, 0, 1, 0]
        res = self.client.put(
            f"/events/participants/update?code={code}&participantId={self.participant.pk}",
            {
                "availabilityInperson": schedule,
                "submitted": 1,
                "expectedVersion": res.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["participant"]["submitted"], 1)

        res = self.client.get("/dashboard/events")
        self.assertEqual(res.status_code, 200)
        self.assertEqual([event["code"] for event in res.data["participating"]], [code])

    def test_non_organizer_cannot_modify_organizer_controls(self):
        code = self.create_event()
        self.authenticate(self.participant)
        self.client.post(f"/events/participants?code={code}", {}, format="json")

        res = self.client.put(
            f"/events/participants/update?code={code}&participantId={self.participant.pk}",
            {"groupName": "A"},
            format="json",
        )
        self.assertEqual(res.status_code, 403)

        res = self.client.put(
            f"/events/weights?code={code}",
            {
                "weights": [
                    {"participantId": str(self.participant.pk), "weight": 0.5, "included": 1}
                ]
            },
            format="json",
        )
        self.assertEqual(res.status_code, 405)

        res = self.client.delete(
            f"/events/participants/update?code={code}&participantId={self.participant.pk}"
        )
        self.assertEqual(res.status_code, 403)

    def test_organizer_can_update_weights_hide_and_unhide(self):
        code = self.create_event()
        self.authenticate(self.participant)
        self.client.post(f"/events/participants?code={code}", {}, format="json")

        self.authenticate(self.organizer)
        participant = Participant.objects.get(event__code=code, member=self.participant)
        res = self.client.patch(
            f"/events/roster/{participant.pk}?code={code}",
            {
                "expectedVersion": participant.version,
                "weight": 0.5,
                "included": True,
            },
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["participant"]["weight"], 0.5)

        res = self.client.delete(
            f"/events/participants/update?code={code}&participantId={self.participant.pk}"
        )
        self.assertEqual(res.status_code, 200)

        res = self.client.put(
            f"/events/participants/update/unhide?code={code}&participantId={self.participant.pk}"
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["participant"]["hidden"], 0)
