const push = jest.fn();

export const replace = jest.fn();

export const redirect = jest.fn();

export const route = { searchParams: new URLSearchParams() };

jest.mock("next/navigation", () => ({
  redirect: (...args) => redirect(...args),
  useRouter: () => ({ push, replace }),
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

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ alt, priority: _priority, ...props }) => (
    <img alt={alt || ""} {...props} />
  ),
}));

jest.mock("@/components/auth/AuthContext", () => ({
  useAuth: jest.fn(),
  AuthProvider: function MockAuthProvider({ children }) {
    return <div data-testid="provider">{children}</div>;
  },
}));

jest.mock("@/lib/api/auth", () => ({
  confirmPasswordReset: jest.fn(),
  requestPasswordResetCode: jest.fn(),
  requestAccountDeletionCode: jest.fn(),
}));

jest.mock("@/lib/shared/navigation", () => ({
  navigateTo: jest.fn(),
  safeNextPath: (value, fallback = "/dashboard") => {
    if (!value || !value.startsWith("/") || value.startsWith("//"))
      return fallback;
    const baseUrl = "https://releviz.invalid";
    const resolved = new URL(value, baseUrl);
    return resolved.origin === baseUrl
      ? `${resolved.pathname}${resolved.search}${resolved.hash}`
      : fallback;
  },
}));

jest.mock(
  "@/components/home/HomePageClient",
  () =>
    function MockHomePageClient() {
      return <div>home client</div>;
    },
);

jest.mock(
  "@/components/event/CreateEventClient",
  () =>
    function MockCreateEventClient({ operation }) {
      return (
        <div>{operation === "edit" ? "edit client" : "create client"}</div>
      );
    },
);

jest.mock(
  "@/components/dashboard/DashboardPageClient",
  () =>
    function MockDashboardPageClient() {
      return <div>dashboard client</div>;
    },
);

jest.mock(
  "@/components/event/EventPageClient",
  () =>
    function MockEventPageClient() {
      return <div>event client</div>;
    },
);
