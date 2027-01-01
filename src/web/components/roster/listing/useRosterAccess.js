import { useState } from "react";
import { startingBrushValue } from "@/components/availability/Availability";

import { useResponseDeadline } from "@/lib/events/useDeadlinePassed";

export function useRosterAccess({ event }) {
  const { now, setNow, deadlinePassed } = useResponseDeadline(event);
  const active = event.status === "active";
  const mutable = active && !deadlinePassed;

  const lockReason = !active
    ? "Responses are closed, so this list is read-only."
    : deadlinePassed
      ? "The response deadline has passed, so people can't be added, invited or changed."
      : "";

  // The drawer brush starts opposite to the event's starting level, matching
  // what participants see in their own editor.
  const startingBrush = startingBrushValue(event);

  // Only a transition closes existing edits. Read-only panels may still open afterwards.
  const [previous, setPrevious] = useState({ active, startingBrush });
  const changed =
    previous.active !== active || previous.startingBrush !== startingBrush;
  if (changed) setPrevious({ active, startingBrush });
  const resetEdits = changed && !active;

  return {
    now,
    setNow,
    active,
    deadlinePassed,
    mutable,
    lockReason,
    startingBrush,
    resetEdits,
  };
}
