import { render } from "@testing-library/react";
import { ManagedScheduleDrawer } from "@/components/organizer/OrganizerPanels";
import { baseEvent } from "@/__tests__/components/results/support/panel";

const drawerEvent = {
  ...baseEvent,
  slotGroups: [
    {
      key: "2026-09-01",
      slots: [
        {
          index: 0,
          startsAt: "2026-09-01T09:00:00Z",
          endsAt: "2026-09-01T09:30:00Z",
        },
        {
          index: 1,
          startsAt: "2026-09-01T09:30:00Z",
          endsAt: "2026-09-01T10:00:00Z",
        },
      ],
    },
  ],
};

export function renderDrawerProps(overrides = {}) {
  return {
    event: drawerEvent,
    mode: "inperson",
    participant: { id: "roster-1", name: "Temporary Taylor" },
    inperson: [0, 1],
    virtual: [0, 0],
    availabilityValue: 1,
    onAvailabilityValueChange: jest.fn(),
    responsesOpen: true,
    saving: false,
    error: "",
    status: "",
    conflictParticipant: null,
    onInpersonPaint: jest.fn(),
    onVirtualPaint: jest.fn(),
    onCopy: jest.fn(),
    onSaveDraft: jest.fn(),
    onSubmit: jest.fn(),
    onReloadLatest: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
}

export function renderDrawer(overrides = {}) {
  const props = renderDrawerProps(overrides);
  return { props, ...render(<ManagedScheduleDrawer {...props} />) };
}
