"use client";

import Link from "next/link";
import Alert from "@/components/feedback/Alert";
import AppHeader from "@/components/layout/AppHeader";
import LoadingState from "@/components/feedback/LoadingState";
import PageHeader from "@/components/layout/PageHeader";
import { useEventDraft } from "@/components/eventForm/state/useEventDraft";
import { useEventSubmission } from "@/components/eventForm/state/useEventSubmission";
import { ScheduleFields } from "@/components/eventForm/fields/ScheduleFields";
import { MeetingFields } from "@/components/eventForm/fields/MeetingFields";
import { AdvancedFields } from "@/components/eventForm/fields/AdvancedFields";
import { EventFeedback } from "@/components/eventForm/fields/EventFeedback";
import { EventActions } from "@/components/eventForm/fields/EventActions";

function CreateEvent({
  operation = "create",
  presentation = "page",
  initialEvent = null,
  focusRequest = null,
  onSaved,
  onCancel,
}) {
  const editing = operation === "edit";
  const inline = presentation === "inline";
  const SectionHeading = inline ? "h5" : "h2";
  const AdvancedHeading = inline ? "h6" : "h3";
  const draft = useEventDraft({ editing, inline, initialEvent });
  const { user, authLoading, loadingEvent, eventCode, eventVersion, error } =
    draft;
  const submission = useEventSubmission(draft, onSaved, focusRequest);
  const { loading, resetRequired, resetConfirmed, handleSubmit } = submission;
  const fields = {
    values: draft.values,
    changeField: draft.changeField,
    fieldErrors: submission.fieldErrors,
    clearFieldError: submission.clearFieldError,
  };

  if (authLoading || !user || loadingEvent) {
    if (inline) {
      return (
        <LoadingState
          label="Loading event..."
          className="create-event-inline-status"
        />
      );
    }
    return (
      <LoadingState page label={editing ? "Loading event..." : "Loading..."} />
    );
  }

  if (
    inline &&
    initialEvent?.organizerUserId &&
    initialEvent.organizerUserId !== user.id
  ) {
    return (
      <div className="create-event-inline-status">
        <Alert variant="danger">Only the organizer can edit this event.</Alert>
      </div>
    );
  }

  if (editing && eventVersion === null) {
    if (inline) {
      return (
        <div className="create-event-inline-status">
          <Alert variant="danger">
            {error || "This event could not be loaded."}
          </Alert>
        </div>
      );
    }
    return (
      <>
        <AppHeader pageTitle="Edit event" contextLabel="Organizer" />
        <main className="page-shell page-shell--narrow create-event-shell">
          <div className="card">
            <div className="card-body d-flex flex-column gap-3">
              <h1 className="h4 mb-0">Unable to edit event</h1>
              <Alert variant="danger">
                {error || "This event could not be loaded."}
              </Alert>
              <div>
                <Link
                  href="/dashboard"
                  className="btn btn-outline-secondary app-btn"
                >
                  <span className="app-btn-label">Return to dashboard</span>
                </Link>
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  // The inline editor sits inside the organizer workspace column, which is
  // far narrower than a page; there the copy stacks above the fields instead
  // of using the two-column `.form-section` grid.
  const sectionClassName = inline
    ? "create-event-section d-flex flex-column gap-3 mb-4"
    : "form-section create-event-section";
  const advancedSectionClassName = inline
    ? "create-event-advanced-section d-flex flex-column gap-3"
    : "form-section create-event-advanced-section pb-0";

  const sections = (
    <>
      <ScheduleFields
        fields={fields}
        SectionHeading={SectionHeading}
        sectionClassName={sectionClassName}
        dateInput={draft.dateInput}
        setDateInput={draft.setDateInput}
      />

      <MeetingFields
        fields={fields}
        editing={editing}
        SectionHeading={SectionHeading}
        sectionClassName={sectionClassName}
      />

      <AdvancedFields
        fields={fields}
        SectionHeading={SectionHeading}
        AdvancedHeading={AdvancedHeading}
        advancedSectionClassName={advancedSectionClassName}
        advancedOpen={submission.advancedOpen}
        setAdvancedOpen={submission.setAdvancedOpen}
      />

      <EventFeedback submission={submission} error={error} />

      <EventActions
        editing={editing}
        inline={inline}
        onCancel={onCancel}
        loading={loading}
        eventCode={eventCode}
        resetRequired={resetRequired}
        resetConfirmed={resetConfirmed}
      />
    </>
  );

  const form = (
    <form
      onSubmit={handleSubmit}
      className={`create-event-form${inline ? " create-event-form--inline" : ""}`}
      noValidate
    >
      {!inline && (
        <PageHeader
          eyebrow="Event setup"
          title={editing ? "Edit event" : "Create event"}
          lede={
            editing
              ? "Review the schedule and response rules before saving your changes."
              : "Set the schedule and response rules, then share one link with everyone."
          }
        />
      )}
      {inline ? (
        sections
      ) : (
        <div className="card">
          <div className="card-body">{sections}</div>
        </div>
      )}
    </form>
  );

  if (inline) return form;

  return (
    <>
      <AppHeader
        pageTitle={editing ? "Edit event" : "Create event"}
        contextLabel={editing ? "Organizer" : undefined}
      />
      <main className="page-shell create-event-shell">{form}</main>
    </>
  );
}

export default CreateEvent;
