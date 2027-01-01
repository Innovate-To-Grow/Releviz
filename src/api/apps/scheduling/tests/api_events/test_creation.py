from apps.scheduling.models import Event
from apps.scheduling.payloads import api_event
from apps.scheduling.services.slots.availability import expected_availability_length
from apps.scheduling.tests.api_events.fixtures import RelevizApiCase


class CreationTests(RelevizApiCase):
    def test_event_create_validation_and_defaults(self):
        self.authenticate(self.organizer)
        invalid_payloads = [
            ({}, "Name is required"),
            ({"name": "x" * 201}, "Event name too long"),
            ({"name": "Planning", "startHour": 9}, "Use startTime"),
            ({"name": "Planning", "startTime": 9}, "HH:MM"),
            (
                {"name": "Planning", "startTime": "12:00", "endTime": "12:00"},
                "must be different",
            ),
            (
                {
                    "name": "Planning",
                    "startTime": "09:10",
                    "endTime": "10:10",
                    "slotMinutes": 30,
                },
                "align to 30-minute",
            ),
            ({"name": "Planning", "slotMinutes": 20}, "slotMinutes must be 15 or 30"),
            ({"name": "Planning", "slotMinutes": True}, "slotMinutes must be 15 or 30"),
            ({"name": "Planning", "days": [7]}, "days must be a non-empty array"),
            ({"name": "Planning", "mode": "phone"}, "Invalid mode"),
            ({"name": "Planning", "location": "x" * 501}, "Location too long"),
            ({"name": "Planning", "daySelectionType": "calendar"}, "Invalid daySelectionType"),
            (
                {"name": "Planning", "daySelectionType": "specific_dates"},
                "specificDates must be a non-empty array",
            ),
            (
                {
                    "name": "Planning",
                    "daySelectionType": "specific_dates",
                    "specificDates": ["07/08/2026"],
                },
                "specificDates must be ISO date strings",
            ),
            (
                {
                    "name": "Planning",
                    "daySelectionType": "specific_dates",
                    "specificDates": ["20260708"],
                },
                "specificDates must be ISO date strings",
            ),
            (
                {
                    "name": "Planning",
                    "daySelectionType": "specific_dates",
                    "specificDates": ["2026-07-08", "2026-07-08"],
                },
                "must not contain duplicates",
            ),
            (
                {
                    "name": "Planning",
                    "daySelectionType": "specific_dates",
                    "specificDates": [f"2026-07-{day:02d}" for day in range(1, 32)]
                    + ["2026-08-01"],
                },
                "at most",
            ),
            (
                {
                    "name": "Planning",
                    "startTime": "00:00",
                    "endTime": "23:45",
                    "slotMinutes": 15,
                    "daySelectionType": "specific_dates",
                    "specificDates": [f"2026-07-{day:02d}" for day in range(1, 12)],
                },
                "at most 1000 availability slots",
            ),
            (
                {"name": "Planning", "participantViewPermission": "everybody"},
                "Invalid participantViewPermission",
            ),
        ]
        for payload, message in invalid_payloads:
            with self.subTest(message=message):
                response = self.client.post("/events", payload, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertIn(message, response.data["error"])

        response = self.client.post(
            "/events",
            {"name": "Virtual", "mode": "virtual"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["event"]["location"], "")
        self.assertIsNone(response.data["event"]["responseDeadline"])
        self.assertTrue(response.data["event"]["remindersEnabled"])
        self.assertEqual(response.data["event"]["reminderHoursBefore"], 24)

        response = self.client.post(
            "/events",
            {
                "name": "Dates",
                "startTime": "09:00",
                "endTime": "10:00",
                "slotMinutes": 30,
                "daySelectionType": "specific_dates",
                "specificDates": ["2026-07-08", "2026-07-09"],
                "participantViewPermission": "all",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        event = Event.objects.get(code=response.data["event"]["code"])
        self.assertEqual(expected_availability_length(event), 4)
        data = api_event(event)
        self.assertEqual(data["specificDates"], ["2026-07-08", "2026-07-09"])
        self.assertEqual(data["slotCount"], 4)
        self.assertEqual([group["date"] for group in data["slotGroups"]], data["specificDates"])

        cross_midnight = self.client.post(
            "/events",
            {
                "name": "Overnight",
                "startTime": "23:00",
                "endTime": "01:00",
                "slotMinutes": 30,
                "days": [1, 3],
            },
            format="json",
        )
        self.assertEqual(cross_midnight.status_code, 201)
        self.assertTrue(cross_midnight.data["event"]["crossesMidnight"])
        self.assertEqual(cross_midnight.data["event"]["slotCount"], 8)

        fifteen_minutes = self.client.post(
            "/events",
            {
                "name": "Quarter hours",
                "startTime": "09:15",
                "endTime": "10:15",
                "slotMinutes": 15,
                "daySelectionType": "specific_dates",
                "specificDates": ["2026-07-20", "2026-07-21"],
            },
            format="json",
        )
        self.assertEqual(fifteen_minutes.status_code, 201)
        self.assertEqual(fifteen_minutes.data["event"]["slotCount"], 8)
        self.assertEqual(
            [
                slot["index"]
                for group in fifteen_minutes.data["event"]["slotGroups"]
                for slot in group["slots"]
            ],
            list(range(8)),
        )
