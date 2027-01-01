export const signup = jest.fn();

export const verifySignup = jest.fn();

export const fetchTempAccessSession = jest.fn();

export const startTemporaryUpgradeRegistration = jest.fn();

export const route = { searchParams: new URLSearchParams() };

jest.mock("next/navigation", () => ({
  useSearchParams: () => route.searchParams,
}));

jest.mock("@/components/auth/AuthContext", () => ({
  useAuth: () => ({ signup, verifySignup, loading: false }),
}));

jest.mock("@/components/layout/BrandLogo", () => ({
  BrandHomeLink: () => <div>Releviz</div>,
}));

jest.mock("@/lib/api/auth", () => ({
  startTemporaryUpgradeRegistration: (...args) =>
    startTemporaryUpgradeRegistration(...args),
}));

jest.mock("@/lib/api/tempAccess", () => ({
  fetchTempAccessSession: (...args) => fetchTempAccessSession(...args),
}));

jest.mock("@/lib/shared/navigation", () => {
  const actual = jest.requireActual("@/lib/shared/navigation");
  return { ...actual, navigateTo: jest.fn() };
});
