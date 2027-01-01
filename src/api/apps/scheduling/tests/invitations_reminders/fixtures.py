"""The reminder preview: what a manual reminder run would do, without doing it."""

import uuid
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Event, EventInvitation


class ReminderPreviewApiCase(TestCase):
    def setUp(self):
        self.organizer = create_member("reminder-owner@example.com", "Org", "Owner")
        self.outsider = create_member("reminder-outsider@example.com", "Other", "Person")
        self.deadline = timezone.now() + timedelta(hours=24)
        self.event = Event.objects.create(
            code="REMPREV1",
            name="Reminder preview",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            response_deadline=self.deadline,
            reminder_hours_before=1,
        )
        self.client = APIClient()
        self.authenticate(self.organizer)
        self.sent = self.invite("sent@example.com", sent=True)
        self.invite("submitted@example.com", sent=True, status=EventInvitation.Status.SUBMITTED)
        self.invite("never-sent@example.com", sent=False)

    def authenticate(self, member):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def invite(self, email, *, sent, status=EventInvitation.Status.INVITED):
        return EventInvitation.objects.create(
            event=self.event,
            email=email,
            invited_by=self.organizer,
            first_sent_at=timezone.now() if sent else None,
            status=status,
        )

    def preview(self, **extra):
        return self.client.post(
            f"/events/reminders?code={self.event.code}",
            {"preview": True, **extra},
            format="json",
        )

    def send(self):
        return self.client.post(
            f"/events/reminders?code={self.event.code}",
            {"idempotencyKey": str(uuid.uuid4())},
            format="json",
        )
