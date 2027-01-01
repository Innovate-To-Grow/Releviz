export const replace = jest.fn();

export const route = { searchParams: new URLSearchParams() };

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => route.searchParams,
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

jest.mock("@/components/auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/lib/api/dashboard", () => ({
  fetchDashboardEvents: jest.fn(),
}));

jest.mock("@/lib/api/events", () => ({
  createEvent: jest.fn(),
  deleteEvent: jest.fn(),
  duplicateEvent: jest.fn(),
  fetchEvent: jest.fn(),
  updateEvent: jest.fn(),
  updateEventLifecycle: jest.fn(),
}));

jest.mock("@/lib/shared/navigation", () => ({
  navigateTo: jest.fn(),
  reloadPage: jest.fn(),
}));
