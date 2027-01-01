const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { PYTHON_BIN, ROOT } = require("../helpers/environment");

function temporaryAccountState(payload) {
  const script = `
import json
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.e2e")
django.setup()

from apps.authn.models import ContactEmail, EmailAuthChallenge
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import Event, EventInvitation, Participant, TemporaryEventSession, UserEvent, Weight

data = json.loads(${JSON.stringify(JSON.stringify(payload))})
event = Event.objects.get(code=data["code"])
contact = ContactEmail.objects.select_related("member").get(email_address=data["email"])
member = contact.member
participant = Participant.objects.get(event=event, member=member)
invitation = EventInvitation.objects.get(event=event, email=data["email"])
weight = Weight.objects.filter(event=event, participant=participant).first()
sessions = TemporaryEventSession.objects.filter(member=member, participant=participant)

print(json.dumps({
    "memberId": str(member.pk),
    "participantPk": str(participant.pk),
    "participantCount": Participant.objects.filter(event=event, member=member).count(),
    "participantName": participant.participant_name,
    "participantVersion": participant.version,
    "submitted": participant.submitted,
    "availabilityInperson": participant.availability_inperson,
    "accessLevel": member.access_level,
    "contactVerified": contact.verified,
    "hasUsablePassword": member.has_usable_password(),
    "invitationMemberId": str(invitation.member_id),
    "invitationFirstSent": invitation.first_sent_at is not None,
    "invitationStatus": invitation.status,
    "invitationOpened": invitation.opened_at is not None,
    "invitationAccepted": invitation.accepted_at is not None,
    "tempAccessChallengeCount": EmailAuthChallenge.objects.filter(
        member=member,
        purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS,
    ).count(),
    "invitationJobCount": EmailDeliveryJob.objects.filter(
        event=event,
        invitation=invitation,
        message_type="invitation",
    ).count(),
    "weightPk": str(weight.pk) if weight else None,
    "weightMemberId": str(weight.participant.member_id) if weight else None,
    "weightValue": float(weight.weight) if weight else None,
    "weightIncluded": weight.included if weight else None,
    "userEventVisible": UserEvent.objects.filter(
        event=event,
        member=member,
        role="participant",
    ).exists(),
    "tempSessionCount": sessions.count(),
    "activeTempSessionCount": sessions.filter(revoked_at__isnull=True).count(),
    "revokedTempSessionCount": sessions.filter(revoked_at__isnull=False).count(),
}))
`;
  const output = execFileSync(PYTHON_BIN, ["-c", script], {
    cwd: ROOT,
    env: {
      ...process.env,
      PYTHONPATH: path.join(ROOT, "src/api"),
      DJANGO_SETTINGS_MODULE: "config.settings.e2e",
    },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(output.trim());
}

module.exports = { temporaryAccountState };
