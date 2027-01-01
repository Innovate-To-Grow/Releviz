import { useState } from "react";
import {
  selectionFromRecommendation,
  selectionKey,
} from "@/lib/meetingWindows";
import {
  isFinalized,
  formatInTimezone,
} from "@/components/results/overview/eventPresentation";
import { TimeTableSection } from "@/components/results/overview/TimeTableSection";
import { FinalizeScalePanelContent } from "@/components/results/finalize/FinalizeScalePanelContent";

// Accepts either a calendar/list selection or a raw recommendation-like
// object ({ channel, startsAt|suggestedStartsAt, endsAt }) so callers and
// tests can pass recommendations straight through.
function normalizeSelection(value, event) {
  if (!value) return null;
  if (value.source && value.metrics) return value;
  return selectionFromRecommendation(value, event);
}

// The one-line state of the Finalize step, shown while it is collapsed.
function finalizeHint(event, selection, recommendedCount = 0) {
  if (isFinalized(event)) {
    return `Finalized · ${formatInTimezone(event.finalMeeting.startsAt, event.timezone)}`;
  }
  if (selection) {
    return `Selected · ${formatInTimezone(selection.startsAt, event.timezone)}`;
  }
  return recommendedCount > 0
    ? `No time selected yet · ${recommendedCount} recommended`
    : "No time selected yet";
}

/**
 * Finalize: the confirmation step, collapsed until a time is picked. A new
 * pick (the workspace hands over a new selection object) opens the step in
 * the same render, so the focus that follows a pick lands on content that
 * is showing; clearing the pick leaves the step as the organizer left it.
 * The disclosure lives outside the keyed content, so a re-pick resets the
 * step's own state without closing it. `picker` (the Recommended times)
 * sits outside the keyed content too: choosing one of them re-keys the
 * content but keeps the list open and the chosen chip focused. So does the
 * location the organizer types, which belongs to the meeting rather than to
 * one candidate time: comparing times must not cost them what they typed.
 */
export function FinalizeScalePanel(props) {
  const { event, headingRef, picker = null, onOpenChange } = props;
  const selection = normalizeSelection(props.selection, event);
  const finalized = isFinalized(event);
  const [open, setOpen] = useState(() => Boolean(selection));
  const [seen, setSeen] = useState(props.selection);
  // Until something is typed, the field shows the event's own location.
  const [typedLocation, setTypedLocation] = useState(null);
  if (props.selection !== seen) {
    setSeen(props.selection);
    if (props.selection) setOpen(true);
  }
  const toggle = (next) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  return (
    <TimeTableSection
      id="organizer-finalize"
      className="finalize-block"
      headingId="organizer-finalize-heading"
      title="Finalize"
      hint={finalizeHint(event, selection, props.recommendedCount)}
      open={open}
      onToggle={toggle}
      headingRef={headingRef}
      focusable
    >
      <p className="finalize-block__description">
        {finalized
          ? "This meeting is finalized. Reactivate the event to choose a different time."
          : "Confirm the selected time and email calendar invitations."}
      </p>
      {picker}
      <FinalizeScalePanelContent
        key={selectionKey(selection) || "no-selection"}
        {...props}
        selection={selection}
        location={typedLocation ?? (event.location || "")}
        onLocationChange={setTypedLocation}
      />
    </TimeTableSection>
  );
}
