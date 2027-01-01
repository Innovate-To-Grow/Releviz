"use client";

import AppButton from "@/components/ui/AppButton";
import { AvailabilitySwatch } from "@/components/availability/Availability";
import { RefreshIcon, SaveIcon } from "@/components/ui/icons";

export { useBlockedSlotsDraft } from "@/components/blockedTimes/useBlockedSlotsDraft";

// The organizer paints with one of two brushes: 1 blocks a slot, 0 opens it.
const MARK_CHOICES = [
  { label: "Blocked", value: 1, swatch: "blocked-paint" },
  { label: "Open", value: 0, swatch: "open" },
];

/**
 * The tools for a blocked-times draft, shown in a bar under the Time Table
 * calendar while the Blocked times step is open: the brush, Clear all, the
 * feedback, Save, and Close (which closes the step and keeps any unsaved
 * marks). Painting itself happens on the calendar.
 */
export default function BlockedSlotsControls({ draft, onDone }) {
  const {
    markValue,
    setMarkValue,
    clearAll,
    save,
    reloadLatest,
    dirty,
    markedCount,
    saving,
    busy,
    locked,
    lockReason,
    lockTitle,
    status,
    failure,
    notice,
  } = draft;

  return (
    <div className="blocked-slots-controls">
      <div className="blocked-slots-controls__row">
        <div className="blocked-slots-controls__brush">
          {/* The group is named for assistive technology; on a phone the
              visible label gives way to the brushes themselves. */}
          <p className="schedule-toolbar__label mb-0 d-none d-sm-block">
            Mark times as
          </p>
          <div
            role="group"
            aria-label="Mark times as"
            className="btn-group availability-choice-group"
          >
            {MARK_CHOICES.map((choice) => {
              const active = markValue === choice.value;
              return (
                <button
                  key={choice.label}
                  type="button"
                  className={`btn btn-sm ${active ? "btn-primary" : "btn-outline-secondary"}`}
                  aria-pressed={active}
                  disabled={locked}
                  onClick={() => setMarkValue(choice.value)}
                >
                  <AvailabilitySwatch level={choice.swatch} />
                  {choice.label}
                </button>
              );
            })}
          </div>
          <AppButton
            variant="outlined"
            size="sm"
            onClick={clearAll}
            disabled={busy}
            title={lockTitle}
          >
            Clear all
          </AppButton>
        </div>
        <div className="blocked-slots-controls__actions">
          <p className="text-secondary small mb-0">
            {markedCount} slots marked
          </p>
          <AppButton
            size="sm"
            icon={<SaveIcon />}
            busy={saving}
            onClick={save}
            disabled={busy || !dirty}
            title={lockTitle}
          >
            {saving ? "Saving…" : "Save blocked times"}
          </AppButton>
          {onDone && (
            <AppButton
              variant="text"
              size="sm"
              onClick={onDone}
              title="Closes the step. Unsaved marks stay until you save or reload."
            >
              Close
            </AppButton>
          )}
        </div>
      </div>

      {/* Feedback stays one short line inside the bar (it is pinned to the
          bottom of the screen while the calendar is tall), so it never
          grows over the surface being painted. */}
      {(locked && lockReason) || notice || status || failure ? (
        <div className="blocked-slots-controls__feedback small">
          {locked && lockReason && (
            <span className="text-secondary">{lockReason}</span>
          )}
          {notice && (
            <span
              role="status"
              className="blocked-slots-controls__note blocked-slots-controls__note--warning"
            >
              {notice}
            </span>
          )}
          {status && (
            <span
              role="status"
              className="blocked-slots-controls__note blocked-slots-controls__note--success"
            >
              {status}
            </span>
          )}
          {failure && (
            <span
              role="alert"
              className="blocked-slots-controls__note blocked-slots-controls__note--danger"
            >
              {failure.message}
              {failure.conflict && (
                <AppButton
                  variant="outlined"
                  size="sm"
                  icon={<RefreshIcon />}
                  onClick={reloadLatest}
                >
                  Reload latest event
                </AppButton>
              )}
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}
