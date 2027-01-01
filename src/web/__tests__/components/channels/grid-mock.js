jest.mock("@/components/availability/ScheduleGrid", () => ({
  __esModule: true,
  default: ({ label = "Availability", schedule = [] }) => (
    <div data-testid={`channel-grid-${label}`}>{schedule.join(",")}</div>
  ),
}));
