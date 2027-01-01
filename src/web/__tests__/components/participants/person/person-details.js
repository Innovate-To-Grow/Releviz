import { render, screen } from "@testing-library/react";
import PersonPanel from "@/components/participants/people/PersonPanel";

export const groups = [
  { id: 1, name: "Design" },
  { id: 2, name: "Engineering" },
];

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
    version: 3,
    ...overrides,
  };
}

export function renderPanel(participant = person(), props = {}) {
  const handlers = {
    onPrev: jest.fn(),
    onNext: jest.fn(),
    onSave: jest.fn().mockResolvedValue(undefined),
    onClose: jest.fn(),
    onEditSchedule: jest.fn(),
    onSendInvitation: jest.fn(),
    onRemove: jest.fn(),
    onOpenGroupPicker: jest.fn().mockResolvedValue(null),
    ...props,
  };
  const utils = render(
    <PersonPanel participant={participant} groups={groups} {...handlers} />,
  );
  return { ...handlers, ...utils };
}

// Labels can carry more text (a required marker) after the name.

export const field = (name) =>
  screen.getByLabelText((label) => label.startsWith(name));

export const save = () => screen.getByRole("button", { name: "Save" });
