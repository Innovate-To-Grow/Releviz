export const route = { pathname: "/" };

jest.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
}));

jest.mock("@/lib/api/auth", () => ({
  changePasswordApi: jest.fn(),
  deleteAccountApi: jest.fn(),
  fetchAuthSession: jest.fn(),
  fetchAuthSessions: jest.fn(),
  fetchProfile: jest.fn(),
  loginWithPassword: jest.fn(),
  logoutApi: jest.fn(),
  requestLoginCode: jest.fn(),
  requestUnifiedEmailAuthCode: jest.fn(),
  revokeAuthSessions: jest.fn(),
  startRegistration: jest.fn(),
  updateProfileApi: jest.fn(),
  verifyLoginCode: jest.fn(),
  verifyRegistration: jest.fn(),
  verifyUnifiedEmailAuthCode: jest.fn(),
}));

jest.mock("@/lib/shared/navigation", () => ({
  navigateTo: jest.fn(),
}));
