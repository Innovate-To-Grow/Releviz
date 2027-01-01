jest.mock("@/components/auth/AuthContext", () => ({ useAuth: jest.fn() }));

jest.mock("@/components/event/CreateEventClient", () => ({
  __esModule: true,
  default: ({ initialEvent, focusRequest, onSaved, onCancel }) => (
    <div data-testid="event-editor" data-focus-field={focusRequest?.field}>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      <button
        type="button"
        onClick={() =>
          onSaved({
            event: {
              ...initialEvent,
              name: "Updated workspace event",
              version: initialEvent.version + 1,
            },
            responsesReset: 0,
          })
        }
      >
        Save changes
      </button>
      <button
        type="button"
        onClick={() =>
          onSaved({
            event: { ...initialEvent, version: initialEvent.version + 1 },
            responsesReset: 2,
          })
        }
      >
        Save and reset responses
      </button>
    </div>
  ),
}));

jest.mock("@/components/organizer/OrganizerPanels", () => ({
  OrganizerHeader: ({ event, controls, live }) => (
    <header>
      <h2>{event.name}</h2>
      <span data-testid="organizer-header-event-status">{event.status}</span>
      {live && (
        <p data-testid="live-sync" data-updated={live.updatedAt ? "yes" : "no"}>
          {live.error || "Live"}
        </p>
      )}
      <div role="group" aria-label="Workspace actions">
        {controls}
      </div>
    </header>
  ),
  ManagedScheduleDrawer: () => null,
}));

jest.mock("@/lib/api/events", () => ({
  confirmFinalMeeting: jest.fn(),
  downloadFinalCalendar: jest.fn(),
  fetchDeliveryRequest: jest.fn(),
  fetchEvent: jest.fn(),
  fetchEventActivity: jest.fn(),
  fetchEventResults: jest.fn(),
  openEventStream: jest.fn(),
  previewDeliveryRetry: jest.fn(),
  previewEventLifecycle: jest.fn(),
  previewFinalMeeting: jest.fn(),
  retryDeliveryRequest: jest.fn(),
  sendReminders: jest.fn(),
  updateEvent: jest.fn(),
  updateEventLifecycle: jest.fn(),
}));

jest.mock("@/lib/api/participants", () => ({
  createManagedParticipant: jest.fn(),
  updateParticipant: jest.fn(),
}));

jest.mock("@/lib/api/roster", () => ({
  cancelRosterImport: jest.fn(),
  commitRosterImport: jest.fn(),
  configureRosterImport: jest.fn(),
  createRosterGroup: jest.fn(),
  createRosterImport: jest.fn(),
  deleteRosterGroup: jest.fn(),
  fetchRoster: jest.fn(),
  fetchRosterGroups: jest.fn(),
  fetchRosterImportRows: jest.fn(),
  fetchRosterSchedule: jest.fn(),
  patchRosterBulk: jest.fn(),
  patchRosterParticipant: jest.fn(),
  renameRosterGroup: jest.fn(),
  sendRosterInvitations: jest.fn(),
}));

jest.mock("@/lib/live/liveStream", () => ({ connectLiveStream: jest.fn() }));
