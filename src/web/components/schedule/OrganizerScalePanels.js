"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import Panel from "@/components/ui/Panel";
import { EditIcon } from "@/components/ui/icons";
import CreateEventClient from "@/components/event/CreateEventClient";
import EventDetailsGrid from "@/components/event/EventDetailsGrid";
import { editLockOf } from "@/components/results/overview/eventPresentation";

export { DeliveryRequestProgress } from "@/components/results/delivery/DeliveryRequestProgress";
export { EventControls } from "@/components/results/overview/EventControls";
export { BlockedTimesSection } from "@/components/results/overview/BlockedTimesSection";
export { ResultsSnapshotPanel } from "@/components/results/snapshot/ResultsSnapshotPanel";
export { FinalizeScalePanel } from "@/components/results/finalize/FinalizeScalePanel";

export const OverviewPanel = forwardRef(function OverviewPanel(
  { event, onEventSaved },
  ref,
) {
  const [editing, setEditing] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [saveStatus, setSaveStatus] = useState("");
  const [focusRequest, setFocusRequest] = useState(null);
  const panelRef = useRef(null);
  const editorHeadingRef = useRef(null);
  const { locked: editLocked, reason: editLockReason } = editLockOf(event);

  const focusEditButton = () => {
    window.setTimeout(
      () =>
        panelRef.current
          ?.querySelector(".organizer-overview-edit-link")
          ?.focus(),
      0,
    );
  };

  // `field` names the setting the organizer came for: the editor opens with
  // that field focused rather than at its heading.
  const openEditor = (field = null) => {
    setSaveStatus("");
    setEditingEvent(event);
    setEditing(true);
    if (field) {
      setFocusRequest({ field });
    } else {
      setFocusRequest(null);
      window.setTimeout(() => editorHeadingRef.current?.focus(), 0);
    }
  };

  const closeEditor = () => {
    setEditing(false);
    setEditingEvent(null);
    setFocusRequest(null);
    focusEditButton();
  };

  const handleSaved = async (result) => {
    await onEventSaved?.(result);
    setSaveStatus("Event changes saved.");
    closeEditor();
  };

  // Lets the rest of the workspace (a deadline notice, say) open the editor
  // here rather than sending the organizer to another page.
  useImperativeHandle(ref, () => ({
    edit: ({ field } = {}) => {
      if (!editLocked) openEditor(field);
    },
  }));

  return (
    <Panel
      ref={panelRef}
      className="organizer-panel organizer-overview-panel"
      headingLevel={3}
      titleId="organizer-overview-heading"
      title="Overview"
      description={
        editLocked
          ? `Review the event schedule and response settings. ${editLockReason}`
          : "Review the event schedule and response settings."
      }
      actions={
        editLocked ? (
          <AppButton
            variant="outlined"
            className="organizer-overview-edit-link"
            icon={<EditIcon />}
            disabled
            title={editLockReason}
          >
            Edit event
          </AppButton>
        ) : (
          <AppButton
            variant="outlined"
            className="organizer-overview-edit-link"
            icon={<EditIcon />}
            onClick={() => openEditor()}
            disabled={editing}
            aria-expanded={editing}
            aria-controls="organizer-inline-event-editor"
          >
            Edit event
          </AppButton>
        )
      }
    >
      <div className="organizer-overview-panel__snapshot">
        <EventDetailsGrid
          event={event}
          variant="organizer"
          extraCards={[
            {
              label: "Access",
              value:
                event.accessMode === "open_link"
                  ? "Anyone with code"
                  : "Invite only",
            },
            {
              label: "Meeting duration",
              value: `${event.meetingDurationMinutes || event.slotMinutes || 30} minutes`,
            },
            { label: "Result revision", value: event.resultsRevision ?? 1 },
          ]}
        />
      </div>
      {saveStatus && (
        <Alert
          variant="success"
          role="status"
          className="organizer-overview-edit-status mt-3"
        >
          {saveStatus}
        </Alert>
      )}
      {editing && editingEvent && (
        <div
          id="organizer-inline-event-editor"
          className="organizer-overview-editor mt-3 p-3 border rounded bg-body-tertiary"
          role="region"
          aria-labelledby="organizer-inline-event-editor-heading"
        >
          <header className="organizer-overview-editor__header mb-3">
            <h4
              id="organizer-inline-event-editor-heading"
              ref={editorHeadingRef}
              tabIndex={-1}
              className="h5 mb-1"
            >
              Edit event
            </h4>
            <p className="text-secondary mb-0">
              Update this event without leaving the workspace.
            </p>
          </header>
          <CreateEventClient
            operation="edit"
            presentation="inline"
            initialEvent={editingEvent}
            focusRequest={focusRequest}
            onSaved={handleSaved}
            onCancel={closeEditor}
          />
        </div>
      )}
    </Panel>
  );
});
