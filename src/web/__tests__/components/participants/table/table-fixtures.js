import { render, screen } from "@testing-library/react";
import ParticipantTable from "@/components/participants/people/ParticipantTable";
function person(id, overrides = {}) {
  return {
    id: String(id),
    participantId: String(id),
    name: `Person ${id}`,
    email: `p${id}@example.com`,
    phone: "",
    groups: [],
    allGroups: false,
    weight: 1,
    included: true,
    submitted: false,
    accountAccess: "temporary",
    organizerManaged: false,
    canOrganizerEditAvailability: true,
    isOrganizer: false,
    canOrganizerEditEmail: true,
    invitationStatus: "not_sent",
    invitationDelivery: null,
    version: 1,
    ...overrides,
  };
}

const people = [person(1), person(2), person(3)];

function renderTable(props = {}) {
  const handlers = {
    onToggleSelect: jest.fn(),
    onTogglePage: jest.fn(),
    onSelectAllMatching: jest.fn(),
    onOpen: jest.fn(),
    onEditSchedule: jest.fn(),
    onSendInvitation: jest.fn(),
    onToggleIncluded: jest.fn(),
    onRemove: jest.fn(),
    onApplyAgain: jest.fn(),
    onDismissConflict: jest.fn(),
  };
  render(<ParticipantTable participants={people} {...handlers} {...props} />);
  return handlers;
}

const pageBox = () =>
  screen.getByRole("checkbox", { name: "Select everyone on this page" });

export { people, person, renderTable, pageBox };
