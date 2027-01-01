import { render, screen } from "@testing-library/react";
import ParticipantRow from "@/components/participants/people/ParticipantRow";

export function person(overrides = {}) {
  return {
    id: "11",
    participantId: "11",
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "",
    groups: [{ id: 1, name: "Design" }],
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

export function renderRow(participant = person(), props = {}) {
  const handlers = {
    onToggleSelect: jest.fn(),
    onOpen: jest.fn(),
    onEditSchedule: jest.fn(),
    onSendInvitation: jest.fn(),
    onToggleIncluded: jest.fn(),
    onRemove: jest.fn(),
    onApplyAgain: jest.fn(),
    onDismissConflict: jest.fn(),
  };
  render(
    <table>
      <tbody>
        <ParticipantRow participant={participant} {...handlers} {...props} />
      </tbody>
    </table>,
  );
  return handlers;
}

export const row = () => screen.getAllByRole("row")[0];

export const openMenu = (user, name = "Ada Lovelace") =>
  user.click(screen.getByRole("button", { name: `Actions for ${name}` }));
