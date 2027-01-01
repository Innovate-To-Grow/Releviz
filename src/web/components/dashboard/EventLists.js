import Link from "next/link";
import EmptyState from "@/components/feedback/EmptyState";
import Panel from "@/components/ui/Panel";
import { AddIcon, CalendarIcon, GroupIcon } from "@/components/ui/icons";
import { EventCard } from "@/components/dashboard/EventCard";

function OrganizedEvents({
  events,
  actionCode,
  onArchive,
  handleDuplicate,
  openDeletePanel,
}) {
  return (
    <div className="d-flex flex-column gap-3">
      {events.map((event) => (
        <EventCard
          key={event.code}
          event={event}
          organizerActions
          busy={actionCode === event.code}
          onArchive={onArchive}
          onDuplicate={handleDuplicate}
          onDeleteRequested={openDeletePanel}
        />
      ))}
    </div>
  );
}

export function EventLists({
  organized,
  actionCode,
  onArchive,
  handleDuplicate,
  openDeletePanel,
  participating,
}) {
  const currentEvents = organized.filter(
    (event) => event.status !== "archived",
  );
  const archivedEvents = organized.filter(
    (event) => event.status === "archived",
  );

  return (
    <>
      <Panel
        title={`My Events (${currentEvents.length})`}
        titleId="dashboard-my-events-heading"
        headingLevel={2}
        aria-labelledby="dashboard-my-events-heading"
      >
        {currentEvents.length > 0 ? (
          <OrganizedEvents
            events={currentEvents}
            actionCode={actionCode}
            onArchive={onArchive}
            handleDuplicate={handleDuplicate}
            openDeletePanel={openDeletePanel}
          />
        ) : archivedEvents.length > 0 ? (
          <EmptyState icon={<CalendarIcon />} title="No active events.">
            Your archived events are listed below.
          </EmptyState>
        ) : (
          <EmptyState
            icon={<CalendarIcon />}
            title="No events organized yet."
            actions={
              <Link
                href="/create"
                className="btn btn-outline-secondary app-btn"
              >
                <span className="app-btn-icon" aria-hidden="true">
                  <AddIcon />
                </span>
                <span className="app-btn-label">Create your first event</span>
              </Link>
            }
          >
            Create an event to start collecting availability.
          </EmptyState>
        )}
      </Panel>

      {archivedEvents.length > 0 && (
        <Panel
          title={`Archived (${archivedEvents.length})`}
          titleId="dashboard-archived-heading"
          headingLevel={2}
          description="Archived events are read-only. Open one and choose Reactivate event to bring it back, duplicate it to start again, or delete it permanently."
          aria-labelledby="dashboard-archived-heading"
        >
          <OrganizedEvents
            events={archivedEvents}
            actionCode={actionCode}
            onArchive={onArchive}
            handleDuplicate={handleDuplicate}
            openDeletePanel={openDeletePanel}
          />
        </Panel>
      )}

      <Panel
        title={`Events I Participate In (${participating.length})`}
        headingLevel={2}
      >
        {participating.length > 0 ? (
          <div className="d-flex flex-column gap-3">
            {participating.map((event) => (
              <EventCard key={event.code} event={event} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<GroupIcon />}
            title="Not participating in any events yet."
          >
            Events you join with an invitation or event code appear here.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
