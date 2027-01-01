import { useState } from "react";
import { EventControls } from "@/components/schedule/OrganizerScalePanels";

export const LIFECYCLE_SUMMARIES = {
  active: "This event is active and accepting responses.",
  closed: "Responses are now closed.",
  finalized:
    "The meeting is finalized. Reactivate the event to collect new responses.",
  archived: "This event is archived.",
};

// Holds the event like the workspace does so lifecycle changes re-render.

export function StatefulEventControls({ initialEvent, ...props }) {
  const [event, setEvent] = useState(initialEvent);
  return <EventControls event={event} setEvent={setEvent} {...props} />;
}
