import Link from "next/link";
import AppButton from "@/components/ui/AppButton";
import StatusBadge from "@/components/feedback/StatusBadge";
import {
  ArchiveIcon,
  ClockIcon,
  CopyIcon,
  DeleteIcon,
  EditIcon,
  GroupIcon,
  LocationIcon,
  OpenIcon,
  VirtualIcon,
} from "@/components/ui/icons";
import { formatDateTimeInTimezone, formatMode } from "@/lib/shared/format";

function ModeIcon({ mode }) {
  const Icon = mode === "virtual" ? VirtualIcon : GroupIcon;
  return (
    <span className="icon-inline" aria-hidden="true">
      <Icon />
    </span>
  );
}

export function EventCard({
  event,
  organizerActions = false,
  busy = false,
  onArchive,
  onDuplicate,
  onDeleteRequested,
}) {
  const eventUrl = `/event?code=${encodeURIComponent(event.code)}`;
  const editLocked =
    event.status === "finalized" || event.status === "archived";
  return (
    <article className="card dashboard-event-card">
      <div className="card-body">
        <h3 className="h5 mb-2">
          <Link href={eventUrl} className="title-link">
            {event.name}
          </Link>
        </h3>
        <div className="meta-row">
          <span>
            <ModeIcon mode={event.mode} />
            {formatMode(event.mode)}
          </span>
          <span>
            Status:{" "}
            <StatusBadge status={event.status}>
              {event.status || "unknown"}
            </StatusBadge>
          </span>
          <span>
            Code: <code>{event.code}</code>
          </span>
          {event.responseDeadline && (
            <span>
              <span className="icon-inline" aria-hidden="true">
                <ClockIcon />
              </span>
              Deadline:{" "}
              {formatDateTimeInTimezone(
                event.responseDeadline,
                event.timezone,
                { timeZoneName: "short" },
              )}
            </span>
          )}
          {event.location && event.location !== "TBD" && (
            <span>
              <span className="icon-inline" aria-hidden="true">
                <LocationIcon />
              </span>
              {event.location}
            </span>
          )}
        </div>

        {organizerActions && (
          <div
            className="d-flex flex-wrap gap-2 mt-3"
            role="group"
            aria-label={`Actions for ${event.name}`}
          >
            <Link href={eventUrl} className="btn btn-outline-secondary app-btn">
              <span className="app-btn-icon" aria-hidden="true">
                <OpenIcon />
              </span>
              <span className="app-btn-label">View</span>
            </Link>
            <Link
              href={`/edit?code=${encodeURIComponent(event.code)}`}
              className={`btn btn-outline-secondary app-btn${editLocked ? " disabled" : ""}`}
              aria-disabled={editLocked}
              onClick={(clickEvent) => {
                if (editLocked) clickEvent.preventDefault();
              }}
            >
              <span className="app-btn-icon" aria-hidden="true">
                <EditIcon />
              </span>
              <span className="app-btn-label">Edit</span>
            </Link>
            <AppButton
              variant="outlined"
              icon={<CopyIcon />}
              disabled={busy}
              onClick={() => onDuplicate(event)}
            >
              Duplicate
            </AppButton>
            {event.status !== "archived" && (
              <AppButton
                variant="outlined"
                icon={<ArchiveIcon />}
                disabled={busy}
                onClick={() => onArchive(event)}
              >
                Archive
              </AppButton>
            )}
            <AppButton
              variant="danger"
              icon={<DeleteIcon />}
              disabled={busy}
              onClick={() => onDeleteRequested(event)}
            >
              Delete
            </AppButton>
          </div>
        )}
      </div>
    </article>
  );
}
