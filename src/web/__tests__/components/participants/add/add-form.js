import { render, screen } from "@testing-library/react";
import AddPersonPanel from "@/components/participants/people/AddPersonPanel";

export function added({ participant = {}, ...overrides } = {}) {
  return {
    participant: {
      id: "21",
      name: "Grace Hopper",
      email: "grace@example.com",
      organizerManaged: false,
      invitationStatus: "not_sent",
      ...participant,
    },
    alreadyExisted: false,
    autoInvited: false,
    ...overrides,
  };
}

export function renderPanel(props = {}) {
  const handlers = {
    onAdd: jest.fn().mockResolvedValue(added()),
    onOpenPerson: jest.fn(),
    onEnterSchedule: jest.fn(),
    onAddMyself: jest.fn(),
    onClose: jest.fn(),
    ...props,
  };
  const utils = render(
    <AddPersonPanel organizerEmail="org@example.com" {...handlers} />,
  );
  return { ...handlers, ...utils };
}

export const name = () => screen.getByLabelText(/^Full name/);

export const email = () => screen.getByLabelText(/^Email/);

export const phone = () => screen.getByLabelText(/^Phone/);

export const add = () => screen.getByRole("button", { name: "Add" });

export const noEmail = () =>
  screen.getByRole("checkbox", {
    name: "They have no email. I'll enter their schedule.",
  });

let uuids;

export const resetAddForm = () => {
  uuids = ["key-1", "key-2", "key-3"];
  if (!globalThis.crypto) globalThis.crypto = {};
  if (!globalThis.crypto.randomUUID) globalThis.crypto.randomUUID = () => "";
  jest
    .spyOn(globalThis.crypto, "randomUUID")
    .mockImplementation(() => uuids.shift());
};

export const restoreAddForm = () => {
  jest.restoreAllMocks();
};
