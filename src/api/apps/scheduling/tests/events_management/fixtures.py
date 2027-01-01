import uuid
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member, token_for
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import Event, EventInvitation, FinalMeeting, Participant, UserEvent


class EventManagementApiCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.organizer = create_member("event-manager@example.com", "Event", "Manager")
        self.other = create_member("event-other@example.com", "Other", "Member")

    def authenticate(self, member=None):
        member = member or self.organizer
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(member)}")

    def event(self, *, code="MANAGE01", **changes):
        values = {
            "code": code,
            "name": "Managed event",
            "organizer": self.organizer,
            "status": Event.Status.ACTIVE,
            "opened_at": timezone.now(),
            "start_minutes": 9 * 60,
            "end_minutes": 10 * 60,
            "slot_minutes": 30,
            "days": [1],
            "timezone": "UTC",
            "location": "TBD",
        }
        values.update(changes)
        event = Event.objects.create(**values)
        UserEvent.objects.get_or_create(
            member=self.organizer,
            event=event,
            role="organizer",
        )
        return event

    def edit(self, event, payload):
        return self.client.put(
            f"/events?code={event.code}",
            payload,
            format="json",
        )

    def duplicate(self, event, payload):
        return self.client.post(
            f"/events/duplicate?code={event.code}",
            payload,
            format="json",
        )

    def delete(self, event, payload):
        return self.client.delete(
            f"/events?code={event.code}",
            payload,
            format="json",
        )

    def participant(self, event, *, submitted=True):
        return Participant.objects.create(
            event=event,
            member=self.other,
            participant_name="Other Member",
            availability_inperson=[1, 0],
            availability_virtual=[0, 1],
            submitted=submitted,
        )

    def invitation(self, event, *, status=EventInvitation.Status.SUBMITTED):
        return EventInvitation.objects.create(
            event=event,
            email=self.other.email,
            member=self.other,
            invited_by=self.organizer,
            status=status,
            accepted_at=timezone.now(),
        )

    def delivery_job(self, event, *, status=EmailDeliveryJob.Status.PENDING, locked_at=None):
        return EmailDeliveryJob.objects.create(
            idempotency_key=f"event-management:{event.code}:{uuid.uuid4()}",
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient=self.other.email,
            subject="Managed event invitation",
            body="Invitation body",
            message_id=f"<{uuid.uuid4()}@releviz.local>",
            event=event,
            status=status,
            locked_at=locked_at,
            lock_token=uuid.uuid4() if locked_at else None,
        )

    def final_meeting(self, event):
        now = timezone.now()
        return FinalMeeting.objects.create(
            event=event,
            starts_at=now + timedelta(days=1),
            ends_at=now + timedelta(days=1, hours=1),
            timezone=event.timezone,
            channel="inperson",
            location=event.location,
            calendar_uid=f"{uuid.uuid4()}@releviz.local",
            confirmed_by=self.organizer,
            confirmed_at=now,
        )
