import Alert from "@/components/feedback/Alert";
import EmptyState from "@/components/feedback/EmptyState";
import { CalendarIcon } from "@/components/ui/icons";
import { useMeetingReview } from "@/components/results/finalize/useMeetingReview";
import {
  useCalendarDownload,
  FinalizedMeeting,
} from "@/components/results/finalize/FinalizedMeeting";
import { isFinalized } from "@/components/results/overview/eventPresentation";
import { useFinalizeFocus } from "@/components/results/finalize/useFinalizeFocus";
import { SelectedMeeting } from "@/components/results/finalize/SelectedMeeting";
import { useAttendanceReview } from "@/components/results/attendance/useAttendanceReview";
import { FinalizeDialog } from "@/components/results/finalize/FinalizeDialog";

function FinalizeStepIndicator({ selection, reviewed, finalized }) {
  const hasSelection = Boolean(selection);
  const steps = [
    {
      label: "Select a time",
      done: finalized || hasSelection,
      active: !finalized && !hasSelection,
    },
    {
      label: "Review attendance",
      done: finalized || reviewed,
      active: !finalized && hasSelection && !reviewed,
    },
    {
      label: "Finalize meeting",
      done: finalized,
      active: !finalized && reviewed,
    },
  ];
  return (
    <ol className="step-indicator" aria-label="Finalize steps">
      {steps.map((step) => (
        <li
          key={step.label}
          className={`step-indicator__item${step.done ? " step-indicator__item--done" : ""}${step.active ? " step-indicator__item--active" : ""}`}
          aria-current={step.active ? "step" : undefined}
        >
          {step.label}
        </li>
      ))}
    </ol>
  );
}

export function FinalizeScalePanelContent({
  event,
  setEvent,
  getToken,
  selection,
  location,
  onLocationChange,
  onDeliveryRequest,
  emptyPrompt = "Pick a time on the calendar.",
}) {
  const meeting = event.finalMeeting;
  const canFinalize = ["active", "closed"].includes(event.status);
  const finalized = isFinalized(event);
  const review = useAttendanceReview({
    event,
    selection,
    getToken,
    canFinalize,
    finalized,
  });
  const approval = useMeetingReview({
    event,
    selection,
    location,
    getToken,
    setEvent,
    onDeliveryRequest,
    recordAttendance: review.recordAttendance,
  });
  const {
    finalizeDialog,
    setFinalizeDialog,
    confirming,
    error,
    setError,
    status,
    handOffFocus,
    confirmationRecipients,
    confirm,
  } = approval;
  const { downloading, download } = useCalendarDownload({
    setError,
    getToken,
    event,
  });
  const downloadRef = useFinalizeFocus({
    finalized,
    finalizeDialog,
    confirming,
    setFinalizeDialog,
    handOffFocusRef: handOffFocus,
  });
  const notices = (status || error) && (
    <div className="d-flex flex-column gap-2">
      {status && (
        <Alert variant="success" role="status">
          {status}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      )}
    </div>
  );
  return (
    <div className="finalize-block__body">
      <FinalizeStepIndicator
        selection={selection}
        reviewed={review.reviewable && review.attendanceReady}
        finalized={finalized}
      />
      {finalized ? (
        <FinalizedMeeting
          meeting={meeting}
          event={event}
          downloadRef={downloadRef}
          download={download}
          downloading={downloading}
          notices={notices}
          attendanceReview={review.attendanceReview}
        />
      ) : selection ? (
        <SelectedMeeting
          event={event}
          selection={selection}
          location={location}
          onLocationChange={onLocationChange}
          canFinalize={canFinalize}
          notices={notices}
          review={review}
          approval={approval}
        />
      ) : (
        <EmptyState
          headingLevel={5}
          className="organizer-empty-state organizer-empty-state--finalize"
          icon={<CalendarIcon />}
          title="No time selected yet"
        >
          <p className="mb-0">{emptyPrompt}</p>
        </EmptyState>
      )}

      <FinalizeDialog
        finalizeDialog={finalizeDialog}
        confirmationRecipients={confirmationRecipients}
        confirming={confirming}
        confirm={confirm}
        setFinalizeDialog={setFinalizeDialog}
      />
    </div>
  );
}
