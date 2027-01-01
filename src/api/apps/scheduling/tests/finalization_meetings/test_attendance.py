import uuid

from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import (
    Event,
    EventInvitation,
    FinalizationRequest,
    FinalMeeting,
    Participant,
)
from apps.scheduling.payloads import api_event, api_final_meeting
from apps.scheduling.services.finalization import (
    build_attendance_review,
    confirm_final_meeting,
    final_delivery_summary,
    final_notification_recipients,
)
from apps.scheduling.tests.finalization_meetings.fixtures import FinalizationDomainCase


class AttendanceTests(FinalizationDomainCase):
    def test_attendance_review_recipient_rules_and_api_shapes(self):
        self.seed_responses()
        normalized = self.normalized()
        review = build_attendance_review(self.event, normalized)

        self.assertEqual(review["slotIndices"], [0, 1, 2, 3])
        self.assertEqual(review["countedResponseTotal"], 3)
        self.assertEqual(review["availableParticipantTotal"], 1)
        self.assertEqual(review["partialParticipantTotal"], 1)
        self.assertEqual(review["unavailableParticipantTotal"], 1)
        self.assertEqual(review["unansweredParticipantTotal"], 1)
        self.assertEqual(review["excludedParticipantTotal"], 2)
        self.assertNotIn("requiredConflictTotal", review)
        # The per-person rows the organizer's attendance table renders: no
        # email addresses, only the fields the workspace shows.
        self.assertEqual(
            review["participants"],
            [
                self.review_row("available", status="available", minimumAvailability=1.0),
                self.review_row("partial", status="partial", minimumAvailability=0.5),
                self.review_row("unavailable", status="unavailable", minimumAvailability=0.0),
            ],
        )
        self.assertEqual(
            review["unansweredParticipants"],
            [self.review_row("unanswered")],
        )
        self.assertEqual(
            review["excludedParticipants"],
            [
                self.review_row("hidden", reason="hidden"),
                self.review_row("excluded", reason="organizerExcluded"),
            ],
        )
        self.assertEqual(
            final_notification_recipients(self.event),
            [
                "available@example.com",
                "excluded@example.com",
                "partial@example.com",
                "unanswered@example.com",
                "unavailable@example.com",
            ],
        )

        result = confirm_final_meeting(
            event_code=self.event.code,
            organizer=self.organizer,
            expected_version=self.event.version,
            idempotency_key=uuid.uuid4(),
            starts_at=normalized["starts_at"],
            ends_at=normalized["ends_at"],
            channel="inperson",
            location="",
        )
        self.assertFalse(result["idempotent"])
        self.assertEqual(len(result["jobs"]), 5)
        self.event.refresh_from_db()
        meeting = FinalMeeting.objects.get(event=self.event)
        self.assertEqual(self.event.status, Event.Status.FINALIZED)
        self.assertEqual(self.event.version, 2)
        self.assertEqual(meeting.location, "Room 101")
        self.assertTrue(meeting.active)
        # The stored snapshot keeps the same rows, still without emails.
        for key in ("participants", "unansweredParticipants", "excludedParticipants"):
            with self.subTest(key=key):
                self.assertEqual(meeting.attendance_snapshot[key], review[key])
                for row in meeting.attendance_snapshot[key]:
                    self.assertNotIn("email", row)
        self.assertEqual(FinalizationRequest.objects.count(), 1)
        self.assertEqual(final_delivery_summary(self.event, meeting)["pending"], 5)
        self.assertEqual(api_event(self.event)["finalMeeting"]["calendarSequence"], 0)
        self.assertIn("attendance", api_final_meeting(meeting, include_attendance=True))
        self.assertIn("[active]", str(meeting))
        request = FinalizationRequest.objects.get()
        self.assertIn(str(request.idempotency_key), str(request))

    def test_unsent_managed_participant_is_excluded_from_final_notifications(self):
        managed = create_member("managed-unsent@example.com", "Managed", "Unsent")
        Participant.objects.create(
            event=self.event,
            member=managed,
            participant_name=managed.display_name(),
        )
        invitation = EventInvitation.objects.create(
            event=self.event,
            email="managed-unsent@example.com",
            member=managed,
            invited_by=self.organizer,
        )

        self.assertNotIn(
            "managed-unsent@example.com",
            final_notification_recipients(self.event),
        )
        invitation.first_sent_at = timezone.now()
        invitation.save(update_fields=["first_sent_at", "updated_at"])
        self.assertIn(
            "managed-unsent@example.com",
            final_notification_recipients(self.event),
        )
