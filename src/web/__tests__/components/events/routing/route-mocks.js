export const route = { searchParams: new URLSearchParams() };

jest.mock("next/navigation", () => ({
  useSearchParams: () => route.searchParams,
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }) => <a href={href}>{children}</a>,
}));

jest.mock("@/components/auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/components/event/EventHeader", () => ({
  __esModule: true,
  default: ({ eventName, eventCode, isOrganizer }) => (
    <div data-testid="event-header" data-organizer={String(isOrganizer)}>
      {eventName}:{eventCode}
    </div>
  ),
}));

jest.mock("@/components/schedule/ParticipantView", () => {
  const React = jest.requireActual("react");
  const EventContext = jest.requireActual(
    "@/components/event/EventContext",
  ).default;

  function MockParticipantView() {
    const { respondIntent, consumeRespondIntent } =
      React.useContext(EventContext);
    return (
      <div
        data-testid="participant-workflow"
        data-respond-intent={String(Boolean(respondIntent))}
      >
        Participant workflow
        <button type="button" onClick={consumeRespondIntent}>
          Consume response intent
        </button>
      </div>
    );
  }

  return { __esModule: true, default: MockParticipantView };
});

jest.mock("@/components/schedule/OrganizerScaleView", () => ({
  __esModule: true,
  default: () => <div>Organizer workflow</div>,
}));

jest.mock("@/lib/api/events", () => ({
  fetchEvent: jest.fn(),
  markInvitationOpened: jest.fn(),
}));

jest.mock("@/lib/shared/navigation", () => ({
  navigateTo: jest.fn(),
  replaceUrl: jest.fn(),
}));
