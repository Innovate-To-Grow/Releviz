import { act, render, screen, waitFor } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/components/auth/AuthContext";
import { clearAuthSession, writeAuthSession } from "@/lib/api/config";
import { fetchAuthSession } from "@/lib/api/auth";
import { route } from "@/__tests__/components/auth/session/session-mocks";

export function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

export function Probe() {
  const auth = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(auth.loading)}</span>
      <span data-testid="user">{auth.user?.displayName || "none"}</span>
      <button onClick={() => auth.login({ email: "a", password: "p" })}>
        login
      </button>
      <button onClick={() => auth.requestEmailLoginCode({ email: "a" })}>
        request-code
      </button>
      <button
        onClick={() => auth.verifyEmailLoginCode({ email: "a", code: "1" })}
      >
        verify-login
      </button>
      <button onClick={() => auth.requestEmailAuthCode({ email: "a" })}>
        request-auth-code
      </button>
      <button
        onClick={() => auth.verifyEmailAuthCode({ email: "a", code: "1" })}
      >
        verify-auth
      </button>
      <button onClick={() => auth.signup({ email: "a" })}>signup</button>
      <button onClick={() => auth.verifySignup({ email: "a", code: "1" })}>
        verify
      </button>
      <button onClick={() => auth.updateProfile({ first_name: "Ada" })}>
        update
      </button>
      <button onClick={() => auth.refreshUser()}>refresh</button>
      <button
        onClick={async () => (window.__sessions = await auth.listSessions())}
      >
        sessions
      </button>
      <button onClick={() => auth.revokeSession("other-session")}>
        revoke-session
      </button>
      <button onClick={() => auth.revokeSession("current-session")}>
        revoke-current
      </button>
      <button onClick={() => auth.logoutAll()}>logout-all</button>
      <button
        onClick={() =>
          auth.changePassword({
            currentPassword: "old",
            newPassword: "new-password",
            newPasswordConfirm: "new-password",
          })
        }
      >
        change-password
      </button>
      <button
        onClick={() =>
          auth.deleteAccount({ password: "old", confirmation: "DELETE" })
        }
      >
        delete-account
      </button>
      <button onClick={() => auth.logout()}>logout</button>
      <button onClick={async () => (window.__token = await auth.getToken())}>
        token
      </button>
    </div>
  );
}

export const resetSessionProvider = () => {
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  clearAuthSession();
  global.fetch = jest.fn().mockResolvedValue(jsonResponse({}, 401));
  route.pathname = "/";
  fetchAuthSession.mockResolvedValue({ user: {} });
  delete window.__token;
  delete window.__sessions;
};

export async function renderWithSession(displayName) {
  const view = render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("loading")).toHaveTextContent("false"),
  );
  act(() => {
    writeAuthSession({ access: "a", user: { displayName } });
  });
  expect(screen.getByTestId("user")).toHaveTextContent(displayName);
  return view;
}

export function navigateClientSide(view, nextPathname) {
  route.pathname = nextPathname;
  view.rerender(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
}
