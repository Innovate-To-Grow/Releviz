"use client";

import { useId, useState } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import { AvailabilityLegend } from "@/components/availability/Availability";
import { CopyIcon } from "@/components/ui/icons";
import ScheduleGrid from "@/components/availability/ScheduleGrid";
import {
  blockedSlotIndices,
  schedulesMatch,
  isPainted,
} from "@/lib/availability/channels";
import { ChannelTabs } from "@/components/channels/ChannelTabs";

/**
 * Single- or dual-channel availability editor.
 *
 * Mixed events keep independent In-person and Virtual schedules behind an
 * accessible tablist. Copying one channel over another asks for confirmation
 * whenever the target was painted, i.e. no longer matches the starting level
 * every slot began at (`startingValue`, 0 for a Busy start).
 */
export default function ScheduleChannelEditor({
  mode,
  slotGroups,
  inperson,
  virtual,
  readOnly,
  showValues = false,
  startingValue = 0,
  onInpersonPaint,
  onVirtualPaint,
  onCopy,
  legend = true,
}) {
  const [activeChannel, setActiveChannel] = useState(
    mode === "virtual" ? "virtual" : "inperson",
  );
  const [pendingCopy, setPendingCopy] = useState(null);
  const tabsId = useId();

  const schedules = { inperson, virtual };
  const channel = mode === "mixed" ? activeChannel : mode;
  const otherChannel = channel === "inperson" ? "virtual" : "inperson";
  const schedule = schedules[channel] || [];
  const targetSchedule = schedules[otherChannel] || [];
  const channelLabel = channel === "virtual" ? "Virtual" : "In-Person";
  const targetLabel = otherChannel === "virtual" ? "Virtual" : "In-Person";
  // Organizer-blocked slots render grey-striped in the grid, so the legend
  // needs a "Blocked" item even when the availability legend is hidden.
  const blockedIndices = blockedSlotIndices(slotGroups);
  const hasBlocked = blockedIndices.size > 0;

  const copySchedule = (source, target) => {
    onCopy?.(source, target);
    setPendingCopy(null);
    setActiveChannel(target);
  };

  const requestCopy = () => {
    if (schedulesMatch(schedule, targetSchedule, blockedIndices)) return;
    if (isPainted(targetSchedule, startingValue, blockedIndices)) {
      setPendingCopy({ source: channel, target: otherChannel });
      return;
    }
    copySchedule(channel, otherChannel);
  };

  return (
    <div className="schedule-channel-editor">
      {mode === "mixed" && (
        <div className="schedule-channel-editor__toolbar">
          <ChannelTabs
            setActiveChannel={setActiveChannel}
            setPendingCopy={setPendingCopy}
            activeChannel={activeChannel}
            tabsId={tabsId}
          />
          <AppButton
            variant="outlined"
            size="sm"
            icon={<CopyIcon />}
            onClick={requestCopy}
            disabled={
              readOnly ||
              schedulesMatch(schedule, targetSchedule, blockedIndices)
            }
          >
            Copy {channelLabel} to {targetLabel}
          </AppButton>
        </div>
      )}

      {pendingCopy && (
        <Alert
          variant="warning"
          role="alertdialog"
          aria-labelledby="schedule-copy-title"
          aria-describedby="schedule-copy-description"
          actions={
            <>
              <AppButton
                variant="filled"
                size="sm"
                onClick={() =>
                  copySchedule(pendingCopy.source, pendingCopy.target)
                }
              >
                Replace schedule
              </AppButton>
              <AppButton
                variant="outlined"
                size="sm"
                onClick={() => setPendingCopy(null)}
              >
                Cancel
              </AppButton>
            </>
          }
        >
          <strong id="schedule-copy-title" className="d-block mb-1">
            Replace {targetLabel} availability?
          </strong>
          <p id="schedule-copy-description" className="mb-0">
            This copies every {channelLabel} value and replaces the current{" "}
            {targetLabel} schedule.
          </p>
        </Alert>
      )}

      {!showValues &&
        (legend ? (
          <AvailabilityLegend
            virtual={channel === "virtual"}
            hasBlocked={hasBlocked}
          />
        ) : hasBlocked ? (
          <AvailabilityLegend
            virtual={channel === "virtual"}
            hasBlocked
            blockedOnly
          />
        ) : null)}

      <div
        role={mode === "mixed" ? "tabpanel" : undefined}
        id={mode === "mixed" ? `${tabsId}-${channel}-panel` : undefined}
        aria-labelledby={
          mode === "mixed" ? `${tabsId}-${channel}-tab` : undefined
        }
      >
        <ScheduleGrid
          schedule={schedule}
          slotGroups={slotGroups}
          readOnly={readOnly}
          showValues={showValues}
          onCellPaint={channel === "virtual" ? onVirtualPaint : onInpersonPaint}
          label={mode === "mixed" ? channelLabel : undefined}
          virtual={channel === "virtual"}
        />
      </div>
    </div>
  );
}
