import { useMemo, useState, useCallback } from "react";
import { blockedSlotIndices } from "@/lib/availability/channels";
import {
  availabilityLabel,
  startingAvailabilityValue,
  startingBrushValue,
} from "@/components/availability/Availability";
export function useSchedulePainting({
  event,
  bufferRef,
  queueAutosave,
  responseChangesDisabled,
  numSlots,
}) {
  const mode = event?.mode || "inperson";
  const blockedIndices = useMemo(
    () => blockedSlotIndices(event?.slotGroups),
    [event?.slotGroups],
  );
  const hasBlockedSlots = blockedIndices.size > 0;
  // Every slot starts at the organizer's chosen level, so the brush defaults
  // to the opposite: people paint over the times that differ.
  const startingValue = startingAvailabilityValue(event);
  const startingBrush = startingBrushValue(event);
  const startsAvailable = startingValue === 1;
  const startingLabel = availabilityLabel(startingValue);
  const [availabilityValue, setAvailabilityValue] = useState(startingBrush);
  // A changed starting level (after the event refreshes) flips the brush too.
  const [brushBaseline, setBrushBaseline] = useState(startingBrush);
  if (brushBaseline !== startingBrush) {
    setBrushBaseline(startingBrush);
    setAvailabilityValue(startingBrush);
  }
  const paintCell = useCallback(
    (channel, index) => {
      const schedule =
        channel === "inperson"
          ? bufferRef.current.inperson
          : bufferRef.current.virtual;
      if (Number(schedule[index]) === availabilityValue) return;
      const next = [...schedule];
      next[index] = availabilityValue;

      if (channel === "inperson") bufferRef.current.setInperson(next);
      else bufferRef.current.setVirtual(next);
      queueAutosave();
    },
    [availabilityValue, bufferRef, queueAutosave],
  );

  const handleInpersonPaint = useCallback(
    (index) => paintCell("inperson", index),
    [paintCell],
  );
  const handleVirtualPaint = useCallback(
    (index) => paintCell("virtual", index),
    [paintCell],
  );

  const copySchedule = (source, target) => {
    const sourceValues =
      source === "inperson"
        ? bufferRef.current.inperson
        : bufferRef.current.virtual;
    const next = [...sourceValues];
    if (target === "inperson") {
      bufferRef.current.setInperson(next);
    } else {
      bufferRef.current.setVirtual(next);
    }
    queueAutosave();
  };
  const fillAll = (value) => {
    if (responseChangesDisabled) return;

    const length = numSlots;
    const filled = () =>
      Array.from({ length }, (_, index) =>
        blockedIndices.has(index) ? 0 : value,
      );
    if (mode !== "virtual") {
      const next = filled();

      bufferRef.current.setInperson(next);
    }
    if (mode !== "inperson") {
      const next = filled();

      bufferRef.current.setVirtual(next);
    }
    queueAutosave();
  };
  return {
    mode,
    hasBlockedSlots,
    startingValue,
    startsAvailable,
    startingLabel,
    availabilityValue,
    setAvailabilityValue,
    handleInpersonPaint,
    handleVirtualPaint,
    copySchedule,
    fillAll,
  };
}
