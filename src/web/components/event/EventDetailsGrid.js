"use client";

import { eventDayText } from "@/components/eventDetails/eventDayText";
import {
  formatDateTimeInTimezone,
  formatMode,
  formatTime,
} from "@/lib/shared/format";
import { OrganizerEventDetails } from "@/components/eventDetails/OrganizerEventDetails";

function InfoCard({ label, value }) {
  return (
    <div className="detail-list__item event-info-item">
      <dt className="event-info-label">{label}</dt>
      <dd className="event-info-value">{value ?? "Not set"}</dd>
    </div>
  );
}

/**
 * Event facts as a definition list. The `organizer` variant shows summary
 * tiles with a collapsible detail list; every other variant renders a compact
 * responsive grid of label/value pairs.
 */
function EventDetailsGrid({ event, extraCards = [], variant = "default" }) {
  const mode = event?.mode || "inperson";
  const dayText = eventDayText(event);
  const finalMeeting = event?.finalMeeting;
  if (variant === "organizer") {
    return <OrganizerEventDetails event={event} extraCards={extraCards} />;
  }

  return (
    <dl
      className={`detail-list event-details-grid event-details-grid--${variant}`}
      aria-label="Event details"
    >
      {variant !== "organizer" && (
        <InfoCard label="Event" value={event?.name} />
      )}
      <InfoCard label="Meeting type" value={formatMode(mode)} />
      <InfoCard
        label="Availability window"
        value={`${formatTime(event?.startTime)} - ${formatTime(event?.endTime)}${
          event?.crossesMidnight ? " (next day)" : ""
        }`}
      />
      <InfoCard
        label="Availability interval"
        value={`${event?.slotMinutes || 30} minutes`}
      />
      <InfoCard label="Response days" value={dayText || "Not set"} />
      <InfoCard label="Timezone" value={event?.timezone || "UTC"} />
      <InfoCard label="Location" value={event?.location || "N/A"} />
      <InfoCard label="Event code" value={event?.code} />
      <InfoCard
        label="Status"
        value={
          event?.status
            ? event.status.charAt(0).toUpperCase() + event.status.slice(1)
            : "Unknown"
        }
      />
      <InfoCard
        label="Response Deadline"
        value={
          event?.responseDeadline
            ? formatDateTimeInTimezone(
                event.responseDeadline,
                event?.timezone,
                { timeZoneName: "short" },
              )
            : "No deadline"
        }
      />
      {finalMeeting && (
        <>
          <InfoCard
            label="Final Start"
            value={formatDateTimeInTimezone(
              finalMeeting.startsAt,
              event?.timezone,
            )}
          />
          <InfoCard
            label="Final End"
            value={formatDateTimeInTimezone(
              finalMeeting.endsAt,
              event?.timezone,
            )}
          />
          <InfoCard
            label="Final Method"
            value={`${formatMode(finalMeeting.channel)} · ${finalMeeting.location}`}
          />
        </>
      )}
      {extraCards.map((card) => (
        <InfoCard key={card.label} label={card.label} value={card.value} />
      ))}
    </dl>
  );
}

export default EventDetailsGrid;
