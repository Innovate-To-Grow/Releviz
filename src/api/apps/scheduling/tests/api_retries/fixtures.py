"""The retry preview: which failed emails a retry would send again, and what they say."""

import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import Event
from apps.scheduling.services.invitations import create_or_reuse_managed_participant

FRONTEND = "https://app.releviz.test"


class DeliveryRetryPreviewCase(TestCase):
    maxDiff = None

    def setUp(self):
        self.organizer = create_member("retry-preview-owner@example.com", "Olive", "Owner")
        self.outsider = create_member("retry-preview-outsider@example.com", "Other", "Person")
        self.client = APIClient()
        self.authenticate(self.organizer)
        self.event = Event.objects.create(
            code="RETRYPV1",
            name="Retry day",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        self.people = {
            name: create_or_reuse_managed_participant(
                event=self.event,
                organizer=self.organizer,
                name=f"{name} Person",
                email=f"{name.lower()}@example.com",
            )["participant"]
            for name in ("Zoe", "Ada", "Bob")
        }

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def invite_everyone(self):
        response = self.client.post(
            f"/events/roster/invitations?code={self.event.code}",
            {"filter": {"all": True}, "idempotencyKey": str(uuid.uuid4())},
            format="json",
        )
        self.assertEqual(response.status_code, 202, response.data)
        return EmailDeliveryRequest.objects.get(pk=response.data["deliveryRequest"]["id"])

    def retry(self, delivery_request, payload):
        return self.client.post(
            f"/events/delivery-requests/{delivery_request.pk}", payload, format="json"
        )

    def preview(self, delivery_request):
        """The preview has a URL of its own, so a server without it cannot retry instead."""

        return self.client.get(f"/events/delivery-requests/{delivery_request.pk}/retry-preview")

    def jobs_state(self, delivery_request):
        return list(
            delivery_request.jobs.order_by("pk").values_list(
                "pk", "status", "attempt_count", "last_error", "updated_at"
            )
        )
