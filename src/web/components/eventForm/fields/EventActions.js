import Link from "next/link";
import AppButton from "@/components/ui/AppButton";
import { AddIcon, SaveIcon } from "@/components/ui/icons";

export function EventActions({
  editing,
  inline,
  onCancel,
  loading,
  eventCode,
  resetRequired,
  resetConfirmed,
}) {
  return (
    <footer className="create-event-actions d-flex flex-wrap justify-content-end align-items-center gap-2 mt-4 pt-3 border-top">
      {editing && inline ? (
        <AppButton
          variant="text"
          className="event-form-cancel"
          onClick={() => onCancel?.()}
          disabled={loading}
        >
          Cancel
        </AppButton>
      ) : editing ? (
        <Link
          href={`/event?code=${encodeURIComponent(eventCode)}`}
          className="btn btn-outline-secondary app-btn event-form-cancel"
        >
          <span className="app-btn-label">Cancel and return to event</span>
        </Link>
      ) : null}
      <AppButton
        className="create-event-submit"
        type="submit"
        busy={loading}
        disabled={loading || (resetRequired && !resetConfirmed)}
        icon={editing ? <SaveIcon /> : <AddIcon />}
      >
        {loading
          ? editing
            ? "Saving..."
            : "Creating..."
          : editing
            ? "Save changes"
            : "Create Event"}
      </AppButton>
    </footer>
  );
}
