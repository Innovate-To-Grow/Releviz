import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import StatusBadge from "@/components/feedback/StatusBadge";
import EmailSendDialog from "@/components/email/EmailSendDialog";
import { previewDeliveryRetry, retryDeliveryRequest } from "@/lib/api/events";
import { useDeliveryProgress } from "@/components/results/delivery/useDeliveryProgress";
import {
  deliveryCounts,
  operationLabel,
  MetricListItem,
} from "@/components/results/delivery/progress";
import {
  isRetryPreview,
  RETRY_PREVIEW_FAILED,
  shownFor,
  emailCount,
} from "@/components/results/delivery/emailPreview";

// `pushed` says the workspace is being told of changes by the server, and
// `liveVersion` counts the times it has been told to look again: each
// change, and each time the stream opens, since the run may have moved while
// it was down. While pushed, the card re-reads the run on each one instead
// of polling for it. `onShowFailed` offers a way to the people whose email
// failed, and `onDismiss` lets a finished run be put away.
export function DeliveryRequestProgress({
  initialRequest,
  getToken,
  onChange,
  pushed = false,
  liveVersion = 0,
  ariaLabel = "Delivery progress",
  onShowFailed = null,
  onDismiss = null,
}) {
  const { request, setRequest, error, retryDialog, setRetryDialog, waiting } =
    useDeliveryProgress({
      initialRequest,
      liveVersion,
      getToken,
      onChange,
      pushed,
    });

  if (!request) return null;
  const counts = deliveryCounts(request);
  const failed = counts.failed;
  const state =
    counts.waiting > 0
      ? { status: "info", label: "In progress" }
      : failed > 0
        ? { status: "warning", label: "Needs attention" }
        : { status: "success", label: "Complete" };

  // A retry re-sends stored emails, so it is reviewed first: which failed
  // emails would go out again (the first of them shown) and which are no
  // longer current and would be canceled. A reply that isn't that review
  // is an error, and a reply for a review that has since been closed is
  // dropped.
  const openRetry = async () => {
    setRetryDialog({ preview: null, busy: false, error: "" });
    try {
      const token = await getToken();
      const preview = await previewDeliveryRetry(request.id, token);
      if (!isRetryPreview(preview)) throw new Error(RETRY_PREVIEW_FAILED);
      setRetryDialog((current) => current && { ...current, preview });
    } catch (requestError) {
      setRetryDialog(
        (current) =>
          current && {
            ...current,
            error: requestError.message || RETRY_PREVIEW_FAILED,
          },
      );
    }
  };

  const retry = async () => {
    setRetryDialog((current) => ({ ...current, busy: true, error: "" }));
    try {
      const token = await getToken();
      const data = await retryDeliveryRequest(request.id, token);
      const updated = data.deliveryRequest || data.request || data;
      setRequest(updated);
      onChange?.(updated);
      setRetryDialog(null);
    } catch (requestError) {
      setRetryDialog((current) => ({
        ...current,
        busy: false,
        error: requestError.message || "Unable to retry failed recipients.",
      }));
    }
  };

  const retryPreview = retryDialog?.preview;
  const retryable = retryPreview?.retryable ?? 0;
  const obsolete = retryPreview?.obsolete ?? 0;
  const retryNote = shownFor(retryPreview?.sample);

  return (
    <div role="group" aria-label={ariaLabel} className="delivery-progress">
      <div className="delivery-progress__header">
        <strong>
          {request.operation
            ? `${operationLabel(request.operation)} delivery`
            : "Email delivery"}
        </strong>
        <StatusBadge status={state.status}>{state.label}</StatusBadge>
      </div>
      <ul className="metric-list delivery-progress__metrics">
        <MetricListItem value={counts.total} label="total" />
        <MetricListItem value={counts.sent} label="sent" />
        <MetricListItem value={counts.waiting} label="queued" />
        <MetricListItem value={counts.failed} label="failed" />
        {counts.canceled > 0 && (
          <MetricListItem value={counts.canceled} label="canceled" />
        )}
      </ul>
      {(failed > 0 || (!waiting && onDismiss)) && (
        <div className="delivery-progress__actions">
          {failed > 0 && (
            <AppButton variant="filled" onClick={() => void openRetry()}>
              Retry failed recipients
            </AppButton>
          )}
          {failed > 0 && onShowFailed && (
            <AppButton variant="text" onClick={onShowFailed}>
              Show failed
            </AppButton>
          )}
          {!waiting && onDismiss && (
            <AppButton variant="text" onClick={onDismiss}>
              Dismiss
            </AppButton>
          )}
        </div>
      )}
      {error && (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      )}
      {retryDialog && (
        <EmailSendDialog
          title="Retry failed recipients"
          recipientCount={retryable}
          recipientsSummary={
            retryable > 0 && (
              <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
                <li>
                  {retryable === 1
                    ? "1 failed email will be sent again"
                    : `${retryable} failed emails will be sent again`}
                </li>
                {obsolete > 0 && (
                  <li>
                    {obsolete === 1
                      ? "1 is no longer current and will be canceled"
                      : `${obsolete} are no longer current and will be canceled`}
                  </li>
                )}
              </ul>
            )
          }
          email={retryPreview?.email ?? null}
          emailNote={
            retryNote &&
            `${retryNote} Each email goes out again as it was written.`
          }
          loading={!retryPreview}
          error={retryDialog.error}
          busy={retryDialog.busy}
          confirmTitle={`Send ${emailCount(retryable)} again now?`}
          sendLabel={`Send ${retryable} again`}
          emptyMessage={
            obsolete > 0
              ? "These failed emails are no longer current for the event, so none can be sent again."
              : "There are no failed emails to send again."
          }
          onConfirm={retry}
          onClose={() => {
            if (!retryDialog.busy) setRetryDialog(null);
          }}
        />
      )}
    </div>
  );
}
