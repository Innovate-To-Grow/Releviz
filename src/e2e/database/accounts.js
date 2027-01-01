const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { PYTHON_BIN, ROOT } = require("../helpers/environment");

function assertOrganizerManagedState(payload) {
  const script = `
import json
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.e2e")
django.setup()

from apps.authn.models import ContactEmail, Member
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import Event, EventInvitation, Participant

data = json.loads(${JSON.stringify(JSON.stringify(payload))})
event = Event.objects.get(code=data["code"])
organizer = Member.objects.get(pk=data["organizer_id"])

assert EventInvitation.objects.filter(event=event).count() == 0
# The email worker webServer is always running, so count by type rather than
# by status: no invitation is ever queued for an organizer-managed person.
assert EmailDeliveryJob.objects.filter(
    event=event,
    message_type=EmailMessageLog.MessageType.INVITATION,
).count() == 0
# The organizer never becomes a participant of their own event.
assert not Participant.objects.filter(event=event, member=organizer).exists()
managed = Participant.objects.filter(event=event, organizer_managed=True)
assert sorted(managed.values_list("participant_name", flat=True)) == sorted(data["names"])
assert managed.get(participant_name=data["names"][0]).contact_phone == data["phone"]
for participant in managed:
    assert participant.contact_email == data["organizer_email"]
    assert participant.member_id != organizer.pk
    assert participant.member.access_level == "temporary"
    assert participant.member.email == ""
    assert not ContactEmail.objects.filter(member=participant.member).exists()
# The shared address still belongs to the organizer alone.
assert ContactEmail.objects.get(email_address=data["organizer_email"]).member_id == organizer.pk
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

function assertDeletedAccountState(payload) {
  const script = `
import json
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.e2e")
django.setup()

from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from apps.authn.models import ContactEmail, EmailAuthChallenge, Member
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import EventInvitation

data = json.loads(${JSON.stringify(JSON.stringify(payload))})

# Deleting an account removes the member outright and cascades to everything
# that referenced it, so nothing addressable by the old identity survives.
assert not Member.objects.filter(pk=data["member_id"]).exists()
assert not ContactEmail.objects.filter(member_id=data["member_id"]).exists()
assert not ContactEmail.objects.filter(email_address__iexact=data["email"]).exists()
assert not EmailAuthChallenge.objects.filter(member_id=data["member_id"]).exists()
assert not EmailDeliveryJob.objects.filter(member_id=data["member_id"]).exists()
assert not EmailMessageLog.objects.filter(recipient=data["email"]).exists()
assert not EventInvitation.objects.filter(email=data["email"]).exists()
assert not EventInvitation.objects.filter(member_id=data["member_id"]).exists()
assert not OutstandingToken.objects.filter(user_id=data["member_id"]).exists()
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

module.exports = { assertDeletedAccountState, assertOrganizerManagedState };
