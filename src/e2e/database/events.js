const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { PYTHON_BIN, ROOT } = require("../helpers/environment");

function assertManagedEventState(payload) {
  const script = `
import json
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.e2e")
django.setup()

from apps.scheduling.models import (
    Event,
    EventDeletionRecord,
    EventDuplicationRequest,
    Participant,
)
from apps.scheduling.services.slots.availability import expected_availability_length

data = json.loads(${JSON.stringify(JSON.stringify(payload))})
event = Event.objects.get(code=data["original_code"])
participant = Participant.objects.get(event=event, member_id=data["organizer_id"])

assert event.name == data["updated_name"]
assert event.status == "archived"
assert event.end_minutes == 17 * 60 + 30
assert participant.submitted is False
assert participant.version == 3
assert len(participant.availability_inperson) == expected_availability_length(event)
assert len(participant.availability_virtual) == expected_availability_length(event)
# The reset re-seeds from the event's starting availability. This event kept
# the Available default, so every slot is 1 (all zeros under the old Busy start).
assert event.starting_availability == "available"
assert all(value == 1 for value in participant.availability_inperson)
assert all(value == 1 for value in participant.availability_virtual)

assert not Event.objects.filter(code=data["deleted_copy_code"]).exists()
deletion = EventDeletionRecord.objects.get(code=data["deleted_copy_code"])
assert str(deletion.organizer_id) == data["organizer_id"]
assert deletion.deleted_version == 1
duplication = EventDuplicationRequest.objects.get(source_event=event)
assert duplication.source_version < event.version
assert duplication.duplicate_event_id is None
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

module.exports = { assertManagedEventState };
