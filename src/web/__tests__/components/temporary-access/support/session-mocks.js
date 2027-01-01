export const route = { searchParams: new URLSearchParams() };

jest.mock("next/navigation", () => ({
  useSearchParams: () => route.searchParams,
}));

jest.mock("@/components/layout/BrandLogo", () => ({
  __esModule: true,
  default: (props) => <div role="img" aria-label={props.alt || "Releviz"} />,
}));

jest.mock("@/components/event/EventDetailsGrid", () => ({
  __esModule: true,
  default: ({ event }) => <div data-testid="event-details">{event.name}</div>,
}));

jest.mock("@/components/schedule/ScheduleChannelEditor", () => ({
  __esModule: true,
  default: ({
    inperson,
    virtual = [],
    readOnly,
    onInpersonPaint,
    onVirtualPaint,
    onCopy,
  }) => (
    <div data-testid="schedule-editor">
      <span>{inperson.join(",")}</span>
      <span data-testid="virtual-values">{virtual.join(",")}</span>
      <button disabled={readOnly} onClick={() => onInpersonPaint(0)}>
        Paint in-person
      </button>
      <button disabled={readOnly} onClick={() => onVirtualPaint?.(1)}>
        Paint virtual
      </button>
      <button onClick={() => onCopy?.("inperson", "virtual")}>
        Copy in-person to virtual
      </button>
    </div>
  ),
}));

jest.mock("@/components/availability/ScheduleGrid", () => ({
  __esModule: true,
  default: ({ label }) => <div data-testid="results-grid">{label}</div>,
}));

jest.mock("@/lib/api/tempAccess", () => ({
  fetchTempAccessSession: jest.fn(),
  logoutTempAccess: jest.fn(),
  openTempAccess: jest.fn(),
  updateTempAccessParticipant: jest.fn(),
}));

jest.mock("@/lib/shared/navigation", () => ({
  navigateTo: jest.fn(),
  replaceUrl: jest.fn((url) => window.history.replaceState({}, "", url)),
}));
