import { useId, useState } from "react";
import {
  CalendarCheckIcon,
  ChevronDownIcon,
  ClockIcon,
  GroupIcon,
  LockIcon,
} from "@/components/ui/icons";
import {
  availabilityLabel,
  startingAvailabilityValue,
} from "@/components/availability/Availability";
import { eventDayText } from "@/components/eventDetails/eventDayText";
import {
  formatDateTimeInTimezone,
  formatMode,
  formatTime,
} from "@/lib/shared/format";
import {
  SummaryItem,
  DetailItem,
} from "@/components/eventDetails/SummaryItems";

// `blockedSlots` is the API's `{ [groupKey]: [row, ...] }` map; anything else
// (missing, malformed, non-array groups) counts as no blocked slots.
function blockedSlotCount(blockedSlots) {
  if (!blockedSlots || typeof blockedSlots !== "object") return 0;
  return Object.values(blockedSlots).reduce(
    (total, rows) => total + (Array.isArray(rows) ? rows.length : 0),
    0,
  );
}

export function OrganizerEventDetails({ event, extraCards }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsId = useId();
  const mode = event?.mode || "inperson";
  const dayText = eventDayText(event);
  const timeWindow = `${formatTime(event?.startTime)} - ${formatTime(
    event?.endTime,
  )}${event?.crossesMidnight ? " (next day)" : ""}`;
  const blockedCount = blockedSlotCount(event?.blockedSlots);
  const scheduleSecondary = `${timeWindow} · ${event?.timezone || "UTC"}${
    blockedCount > 0 ? ` · ${blockedCount} slots blocked` : ""
  }`;
  const responseDeadline = event?.responseDeadline
    ? `Deadline ${formatDateTimeInTimezone(
        event.responseDeadline,
        event?.timezone,
        { timeZoneName: "short" },
      )}`
    : "No deadline";
  const extraValue = (label, fallback) =>
    extraCards.find((card) => card.label === label)?.value ?? fallback;
  const access = extraValue(
    "Access",
    event?.accessMode === "open_link" ? "Anyone with code" : "Invite only",
  );
  const meetingDuration = extraValue(
    "Meeting duration",
    `${event?.meetingDurationMinutes || event?.slotMinutes || 30} minutes`,
  );
  const resultRevision = extraValue(
    "Result revision",
    event?.resultsRevision ?? 1,
  );
  const status = event?.status
    ? event.status.charAt(0).toUpperCase() + event.status.slice(1)
    : "Unknown";
  const finalMeeting = event?.finalMeeting;
  const finalWindow = finalMeeting
    ? `${formatDateTimeInTimezone(
        finalMeeting.startsAt,
        event?.timezone,
      )} - ${formatDateTimeInTimezone(finalMeeting.endsAt, event?.timezone)}`
    : null;

  return (
    <div className="event-overview" aria-label="Event overview">
      <dl
        className="summary-tiles event-overview-summary"
        aria-label="Key event information"
      >
        <SummaryItem
          icon={ClockIcon}
          label="Schedule"
          primary={dayText || "Days not set"}
          secondary={scheduleSecondary}
        />
        <SummaryItem
          icon={GroupIcon}
          label="Meeting"
          primary={`${formatMode(mode)} · ${meetingDuration}`}
          secondary={event?.location || "Location not set"}
        />
        <SummaryItem
          icon={LockIcon}
          label="Responses"
          primary={access}
          secondary={responseDeadline}
        />
        {finalMeeting && (
          <SummaryItem
            icon={CalendarCheckIcon}
            label="Confirmed meeting"
            primary={finalWindow}
            secondary={`${formatMode(finalMeeting.channel)} · ${finalMeeting.location || "Location not set"}`}
            confirmed
          />
        )}
      </dl>

      <div className="event-overview-disclosure mt-3">
        <button
          type="button"
          className="btn btn-link btn-sm px-0 app-btn event-overview-disclosure__toggle"
          aria-expanded={detailsOpen}
          aria-controls={detailsId}
          onClick={() => setDetailsOpen((open) => !open)}
        >
          <span>{detailsOpen ? "Hide details" : "Show all details"}</span>
          <span
            className="app-btn-icon"
            aria-hidden="true"
            style={{
              transform: detailsOpen ? "rotate(180deg)" : undefined,
              transition: "transform 150ms ease",
            }}
          >
            <ChevronDownIcon />
          </span>
        </button>
        {detailsOpen && (
          <dl
            id={detailsId}
            className="detail-list detail-list--compact event-overview-details mt-2 p-3 rounded border bg-body-tertiary"
            aria-label="Additional event details"
          >
            <DetailItem
              label="Availability interval"
              value={`${event?.slotMinutes || 30} minutes`}
            />
            <DetailItem
              label="Participants start as"
              value={availabilityLabel(startingAvailabilityValue(event))}
            />
            <DetailItem label="Event code" value={event?.code} />
            <DetailItem label="Status" value={status} />
            <DetailItem label="Result revision" value={resultRevision} />
          </dl>
        )}
      </div>
    </div>
  );
}
