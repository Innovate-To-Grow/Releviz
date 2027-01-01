from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event


class LifecycleApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("lifecycle-organizer@example.com", "Org", "Owner")
        self.participant = create_member("lifecycle-participant@example.com", "Pat", "Person")
        self.other = create_member("lifecycle-other@example.com", "Other", "Person")
        self.event = Event.objects.create(
            code="LIFECYCLE",
            name="Lifecycle",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            access_mode="open_link",
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            days=[1],
            opened_at=timezone.now(),
        )

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def join(self):
        self.authenticate(self.participant)
        response = self.client.post(
            f"/events/participants?code={self.event.code}",
            {},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        return response.data["participant"]

    def transition(self, status, expected_version, *, deadline_marker=False, deadline=None):
        payload = {"status": status, "expectedVersion": expected_version}
        if deadline_marker:
            payload["responseDeadline"] = deadline
        return self.client.put(
            f"/events/lifecycle?code={self.event.code}",
            payload,
            format="json",
        )
