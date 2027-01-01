/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/session/session-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import AuthContext, {
  AuthProvider,
  useAuth,
} from "@/components/auth/AuthContext";
import { readAuthSession, writeAuthSession } from "@/lib/api/config";
import {
  resetSessionProvider,
  jsonResponse,
  Probe,
} from "@/__tests__/components/auth/session/session-provider";

describe("AuthContext", () => {
  beforeEach(resetSessionProvider);

  test("throws when useAuth is outside provider", () => {
    expect(AuthContext).toBeTruthy();
    function BadProbe() {
      useAuth();
      return null;
    }
    expect(() => render(<BadProbe />)).toThrow(
      "useAuth must be used within AuthProvider",
    );
  });

  test("hydrates a session from the refresh cookie without Web Storage", async () => {
    localStorage.setItem("releviz.auth", "legacy-secret");
    global.fetch.mockResolvedValueOnce(
      jsonResponse({
        access: "cookie-access",
        user: { displayName: "Cookie User" },
      }),
    );
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("Cookie User");
    expect(readAuthSession().access).toBe("cookie-access");
    expect(localStorage.getItem("releviz.auth")).toBeNull();
  });

  test("clears in-memory auth when cookie hydration throws", async () => {
    writeAuthSession({ access: "stale", user: { displayName: "Stale User" } });
    global.fetch.mockRejectedValueOnce(new Error("network down"));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(readAuthSession()).toBeNull();
  });
});
