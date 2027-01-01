// The import sheet has its own suite; here it only reports what it commits
// and asks to be closed.

jest.mock("@/components/schedule/RosterImportWizard", () => ({
  __esModule: true,
  default: ({ onCommitted, onSendInvitations, onClose }) => (
    <div data-testid="import-wizard">
      <button
        type="button"
        onClick={() =>
          onCommitted({
            receipt: { importedCount: 2, createdCount: 2, updatedCount: 0 },
            autoInvitedCount: 1,
            sendInvitations: true,
            deliveryRequest: { id: "import-delivery", recipientCount: 1 },
            event: { code: "ROSTER1", status: "active", version: 9 },
          })
        }
      >
        Commit import
      </button>
      <button
        type="button"
        onClick={() =>
          onCommitted({
            receipt: { mode: "rebuild", importedCount: 1, createdCount: 1 },
            sendInvitations: false,
          })
        }
      >
        Commit rebuild
      </button>
      <button type="button" onClick={onClose}>
        Close import
      </button>
      <button
        type="button"
        onClick={() => {
          onClose();
          onSendInvitations(["p-1", "p-2"]);
        }}
      >
        Review invitations
      </button>
    </div>
  ),
}));

// The channel editor is exercised in its own suite; here it only needs to
// report the arrays it receives and let a test paint or copy them.

jest.mock("@/components/schedule/ScheduleChannelEditor", () => ({
  __esModule: true,
  default: ({
    inperson,
    virtual,
    readOnly,
    onInpersonPaint,
    onVirtualPaint,
    onCopy,
  }) => (
    <div data-testid="channel-editor" data-readonly={String(readOnly)}>
      <span data-testid="inperson-values">{inperson.join(",")}</span>
      <span data-testid="virtual-values">{virtual.join(",")}</span>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => onInpersonPaint(0)}
      >
        Paint in-person
      </button>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => onVirtualPaint(1)}
      >
        Paint virtual
      </button>
      <button type="button" onClick={() => onCopy("inperson", "virtual")}>
        Copy in-person to virtual
      </button>
      <button type="button" onClick={() => onCopy("virtual", "inperson")}>
        Copy virtual to in-person
      </button>
    </div>
  ),
}));

jest.mock("@/lib/api/participants", () => ({
  createManagedParticipant: jest.fn(),
  joinEvent: jest.fn(),
  updateParticipant: jest.fn(),
}));

jest.mock("@/lib/api/events", () => ({
  sendReminders: jest.fn(),
}));

jest.mock("@/lib/api/roster", () => ({
  createRosterGroup: jest.fn(),
  deleteRosterGroup: jest.fn(),
  deleteRosterParticipant: jest.fn(),
  fetchRoster: jest.fn(),
  fetchRosterGroups: jest.fn(),
  fetchRosterSchedule: jest.fn(),
  includeOnlyRosterGroup: jest.fn(),
  patchRosterBulk: jest.fn(),
  patchRosterParticipant: jest.fn(),
  renameRosterGroup: jest.fn(),
  sendRosterInvitations: jest.fn(),
}));
