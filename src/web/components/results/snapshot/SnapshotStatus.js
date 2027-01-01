import Alert from "@/components/feedback/Alert";

export function SnapshotStatus({ live, picker }) {
  const { snapshot } = live;
  const { blockedSlotIndices } = picker;

  return (
    <>
      {" "}
      {snapshot.status === "refreshing" && (
        <Alert variant="info" role="status" icon={false}>
          <span className="d-inline-flex align-items-center gap-2">
            <span
              className="spinner-border spinner-border-sm"
              aria-hidden="true"
            />
            <span>
              Results are updating.
              {snapshot.results
                ? " Showing the last calculated results meanwhile."
                : ""}
            </span>
          </span>
        </Alert>
      )}
      {snapshot.status === "failed" && (
        <Alert variant="danger" role="alert">
          The results could not be calculated. It will be retried automatically
          {snapshot.results
            ? "; the last calculated results stay on screen."
            : "."}
        </Alert>
      )}
      {blockedSlotIndices.length > 0 && (
        <p className="text-secondary small mb-0">
          {blockedSlotIndices.length} blocked slots are excluded from these
          results.
        </p>
      )}
    </>
  );
}
