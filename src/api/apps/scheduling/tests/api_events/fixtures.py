from django.test import TestCase
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for


class RelevizApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("organizer@example.com", "Org", "Owner")
        self.participant = create_member("participant@example.com", "Part", "Person")

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def create_event(self, **overrides):
        self.authenticate(self.organizer)
        res = self.client.post(
            "/events",
            {
                "name": "Planning",
                "startTime": "09:00",
                "endTime": "11:00",
                "slotMinutes": 30,
                "days": [1, 2],
                "mode": "mixed",
                "location": "Room 1",
                "status": "active",
                "accessMode": "open_link",
                **overrides,
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        event = res.data["event"]
        self.assertEqual(event["status"], "active")
        return event["code"]
