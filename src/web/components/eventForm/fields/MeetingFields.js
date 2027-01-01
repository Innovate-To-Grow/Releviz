import FormField from "@/components/ui/FormField";
import { LabelRow, ToggleChip } from "@/components/eventForm/fields/Controls";
import { DurationFields } from "@/components/eventForm/fields/DurationFields";

const DEADLINE_HELP =
  "Optional. People can't respond after this time; without one, responses stay open until you close them.";

const MODES = [
  { value: "inperson", label: "In-Person" },
  { value: "virtual", label: "Virtual" },
  { value: "mixed", label: "Mixed" },
];

export function MeetingFields({
  fields,
  editing,
  SectionHeading,
  sectionClassName,
}) {
  const { values, changeField } = fields;
  const {
    mode,
    location,
    accessMode,
    startingAvailability,
    eventTimezone,
    responseDeadline,
  } = values;

  return (
    <section
      className={sectionClassName}
      aria-labelledby="meeting-access-heading"
    >
      <div className="form-section__copy">
        <span className="section-index" aria-hidden="true">
          02
        </span>
        <div className="min-w-0">
          <SectionHeading id="meeting-access-heading" className="h5">
            Meeting &amp; access
          </SectionHeading>
          <p>
            Choose how the group meets, the event timezone and length, who can
            join, and when responses close.
          </p>
        </div>
      </div>

      <div className="form-section__fields">
        <div>
          <LabelRow>Meeting Type</LabelRow>
          <div className="chip-group" role="group" aria-label="Meeting type">
            {MODES.map((meetingMode) => (
              <ToggleChip
                key={meetingMode.value}
                label={meetingMode.label}
                active={mode === meetingMode.value}
                onClick={() => changeField("mode", meetingMode.value)}
              />
            ))}
          </div>
        </div>

        {mode !== "virtual" && (
          <FormField id="event-location" label="Location / Address">
            <input
              type="text"
              className="form-control"
              value={location}
              placeholder="TBD"
              autoComplete="off"
              onChange={(event) => changeField("location", event.target.value)}
            />
          </FormField>
        )}

        <DurationFields fields={fields} />
        <p className="form-text mb-0">
          Times are shown in this timezone. Meeting duration determines how much
          continuous availability a recommendation needs.
        </p>

        <FormField
          id="event-access"
          label="Event Access"
          help="Invite-only events restrict access to participants and the organizer."
        >
          <select
            className="form-select"
            aria-label="Event Access"
            value={accessMode}
            onChange={(event) => changeField("accessMode", event.target.value)}
          >
            <option value="invite_only">Invite only</option>
            <option value="open_link">Anyone with the event code</option>
          </select>
        </FormField>

        <FormField
          id="starting-availability"
          label="Participants start as"
          help={
            editing
              ? "Changing this updates people who have not started their schedule yet."
              : "Participants paint over the times to change. Starting Available means they mark the times that do not work."
          }
        >
          <select
            className="form-select"
            aria-label="Participants start as"
            value={startingAvailability}
            onChange={(event) =>
              changeField("startingAvailability", event.target.value)
            }
          >
            <option value="available">
              Available (they mark the times that do not work)
            </option>
            <option value="busy">Busy (they mark the times that work)</option>
          </select>
        </FormField>

        <FormField
          id="response-deadline"
          label="Response Deadline"
          help={
            eventTimezone.trim()
              ? `${DEADLINE_HELP} Uses the event timezone (${eventTimezone.trim()}).`
              : DEADLINE_HELP
          }
        >
          <input
            className="form-control"
            aria-label="Response Deadline"
            type="datetime-local"
            value={responseDeadline}
            onChange={(event) =>
              changeField("responseDeadline", event.target.value)
            }
          />
        </FormField>
      </div>
    </section>
  );
}
