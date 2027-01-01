const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { PYTHON_BIN, ROOT } = require("../helpers/environment");

function assertDatabaseState(payload) {
  const script = `
import json
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.e2e")
django.setup()

from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from apps.authn.models import Member
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.scheduling.models import Event, EventInvitation, FinalMeeting, Participant, UserEvent, Weight
from apps.scheduling.services.slots.availability import expected_availability_length

data = json.loads(${JSON.stringify(JSON.stringify(payload))})
event = Event.objects.get(code=data["code"])
organizer = Member.objects.get(pk=data["organizer_id"])
participant_member = Member.objects.get(pk=data["participant_id"])
participant = Participant.objects.get(event=event, member=participant_member)
weight = Weight.objects.get(event=event, participant=participant)

# Member.email is vestigial; the address lives on the primary ContactEmail.
assert organizer.get_primary_email() == data["organizer_email"]
assert participant_member.get_primary_email() == data["participant_email"]
assert event.organizer_id == organizer.pk
assert participant.submitted is True
assert isinstance(participant.availability_inperson, list)
assert isinstance(participant.availability_virtual, list)
assert len(participant.availability_inperson) == expected_availability_length(event)
assert len(participant.availability_virtual) == expected_availability_length(event)
assert list(participant.groups.values_list("name", flat=True)) == ["E2E Group"]
assert participant.all_groups is False
assert participant.sort_order == 1
assert participant.hidden is False
assert weight.weight == 0.5
assert weight.included is True
assert event.response_deadline is not None
assert event.reminders_enabled is True
assert event.status == "finalized"
assert event.start_minutes == 9 * 60
assert event.end_minutes == 17 * 60
assert event.slot_minutes == 30
assert event.meeting_duration_minutes == 60
assert event.spans_next_day is False
assert UserEvent.objects.filter(event=event, member=organizer, role="organizer").exists()
assert UserEvent.objects.filter(event=event, member=participant_member, role="participant").exists()
# Refresh sessions live in SimpleJWT's outstanding-token table; a live session
# is one that has not expired and has not been blacklisted.
def live_sessions(member):
    return OutstandingToken.objects.filter(
        user=member,
        expires_at__gt=timezone.now(),
        blacklistedtoken__isnull=True,
    )

assert live_sessions(organizer).exists()
assert live_sessions(participant_member).exists()

registered_invitation = EventInvitation.objects.get(event=event, email=data["participant_email"])
manual_invitation = EventInvitation.objects.get(event=event, email=data["manual_email"])
assert registered_invitation.member_id == participant_member.pk
assert registered_invitation.status == "submitted"
assert registered_invitation.opened_at is not None
assert registered_invitation.joined_at is not None
assert registered_invitation.draft_saved_at is not None
assert registered_invitation.submitted_at is not None
assert manual_invitation.member_id is not None
manual_participant = Participant.objects.get(event=event, member_id=manual_invitation.member_id)
assert sorted(manual_participant.groups.values_list("name", flat=True)) == ["E2E Group", "E2E Second"]
assert sorted(event.participant_groups.values_list("name", flat=True)) == ["E2E Group", "E2E Second"]
assert manual_invitation.status == "invited"
assert manual_invitation.reminder_sent_at is not None
# Authentication mail is delivered straight by the authn sender and is not
# recorded as a delivery job, so only event mail appears in these tables.
assert not EmailDeliveryJob.objects.filter(
    message_type__in=["verification", "welcome", "login_alert"],
).exists()
assert EmailMessageLog.objects.filter(event=event, message_type="invitation", status="sent").count() >= 2
assert EmailMessageLog.objects.filter(event=event, message_type="reminder", status="sent").count() >= 1
assert EmailDeliveryJob.objects.filter(event=event, message_type="invitation", status="sent", invitation__isnull=False).count() == 2
assert EmailDeliveryJob.objects.filter(event=event, message_type="reminder", status="sent", invitation__isnull=False).count() == 1
invitation_request = EmailDeliveryRequest.objects.get(event=event, operation="invitation")
reminder_request = EmailDeliveryRequest.objects.get(event=event, operation="reminder")
assert invitation_request.recipient_count == 2
assert invitation_request.created_job_count == 2
assert invitation_request.jobs.count() == 2
assert reminder_request.recipient_count == 1
assert reminder_request.created_job_count == 1
assert reminder_request.jobs.count() == 1
meeting = FinalMeeting.objects.get(event=event)
assert meeting.active is True
assert meeting.calendar_uid == data["calendar_uid"]
assert meeting.calendar_sequence == 2
# The organizer finalizes whichever window ranks first, so compare against the
# start time the API reported rather than a fixed hour.
assert meeting.starts_at.isoformat() == data["final_starts_at"]
assert EmailDeliveryJob.objects.filter(event=event, message_type="final_confirmation", status="sent").count() == 4
assert EmailDeliveryJob.objects.filter(event=event, message_type="final_cancellation", status="sent").count() == 2
assert EmailMessageLog.objects.filter(event=event, message_type="final_confirmation", status="sent").count() == 4
assert EmailMessageLog.objects.filter(event=event, message_type="final_cancellation", status="sent").count() == 2
`;
  execFileSync(PYTHON_BIN, ["-c", script], {
    cwd: ROOT,
    env: {
      ...process.env,
      PYTHONPATH: path.join(ROOT, "src/api"),
      DJANGO_SETTINGS_MODULE: "config.settings.e2e",
    },
    stdio: "pipe",
  });
}

module.exports = { assertDatabaseState };
