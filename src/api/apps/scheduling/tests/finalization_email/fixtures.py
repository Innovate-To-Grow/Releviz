"""Previews of the final confirmation and of the cancellation a reactivation sends."""

import uuid

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.models import (
    Event,
    EventInvitation,
    FinalizationRequest,
    FinalMeeting,
    Participant,
)

FRONTEND = "https://app.releviz.test"


SENDER = "noreply@releviz.test"


class FinalEmailPreviewCase(TestCase):
    maxDiff = None

    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("final-preview-owner@example.com", "Org", "Owner")
        self.other = create_member("final-preview-other@example.com", "Other", "Person")
        self.event = Event.objects.create(
            code="FINPREV1",
            name="Final preview",
            organizer=self.organizer,
            mode="mixed",
            location="Main Room",
            timezone="UTC",
            start_minutes=9 * 60,
            end_minutes=12 * 60,
            slot_minutes=30,
            meeting_duration_minutes=120,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
            status=Event.Status.ACTIVE,
            opened_at=timezone.now(),
        )
        # Zed and Pat were invited and are on the roster; Hana is hidden, and
        # the walk-in address never joined, so neither hears about the meeting.
        self.people = {
            label: self.person(label, hidden=label == "hana") for label in ("zed", "pat", "hana")
        }
        EventInvitation.objects.create(
            event=self.event,
            email="walk-in@example.com",
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        self.payload = {
            "startsAt": "2026-07-20T09:00:00+00:00",
            "endsAt": "2026-07-20T11:00:00+00:00",
            "channel": "inperson",
            "location": "",
        }
        self.authenticate(self.organizer)

    def person(self, label, *, hidden=False):
        member = create_member(f"{label}@example.com", label.title(), "Person")
        Participant.objects.create(
            event=self.event,
            member=member,
            participant_name=f"{label.title()} Roster",
            availability_inperson=[1] * 6,
            availability_virtual=[1] * 6,
            submitted=True,
            hidden=hidden,
        )
        EventInvitation.objects.create(
            event=self.event,
            email=member.email,
            member=member,
            invited_by=self.organizer,
            first_sent_at=timezone.now(),
        )
        return member

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def stored(self):
        return {
            "meetings": FinalMeeting.objects.count(),
            "jobs": list(
                EmailDeliveryJob.objects.order_by("pk").values_list("pk", "status", "updated_at")
            ),
            "requests": EmailDeliveryRequest.objects.count(),
            "finalizations": FinalizationRequest.objects.count(),
            "event": Event.objects.values_list("status", "version", "updated_at").get(
                pk=self.event.pk
            ),
        }

    def finalization_preview(self):
        response = self.client.post(
            f"/events/finalization/preview?code={self.event.code}", self.payload, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def confirm(self):
        self.event.refresh_from_db()
        response = self.client.put(
            f"/events/finalization?code={self.event.code}",
            {
                **self.payload,
                "expectedVersion": self.event.version,
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(response.status_code, 202, response.data)
        self.event.refresh_from_db()
        return response.data

    def lifecycle_preview(self, payload, *, code=None):
        return self.client.post(
            f"/events/lifecycle/preview?code={code or self.event.code}", payload, format="json"
        )
