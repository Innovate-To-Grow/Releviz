/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/temporary-access/support/session-mocks";

import "@testing-library/jest-dom";

import { openTempAccess } from "@/lib/api/tempAccess";
import { useInvitationLink } from "@/__tests__/components/temporary-access/support/invitation";
import { render, screen } from "@testing-library/react";

import TempAccessClient from "@/app/temp-access/TempAccessClient";
import { fetchTempAccessSession } from "@/lib/api/tempAccess";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";
import {
  session,
  participant,
} from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("restores a restricted session and builds an email-free server-bound upgrade link", async () => {
    render(<TempAccessClient />);

    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You are responding as Temporary Taylor"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /dashboard/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /settings/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Upgrade to full access" }),
    ).toHaveAttribute(
      "href",
      "/signup?upgrade=temporary&code=ABC123&next=%2Fevent%3Fcode%3DABC123",
    );
    const upgradeHref = screen
      .getByRole("link", { name: "Upgrade to full access" })
      .getAttribute("href");
    expect(new URLSearchParams(upgradeHref.split("?")[1]).has("email")).toBe(
      false,
    );
    expect(upgradeHref).not.toContain("lockedEmail");
    expect(openTempAccess).not.toHaveBeenCalled();
  });

  test("lets an explicit invitation override an existing same-event cookie session", async () => {
    useInvitationLink("invite-for-a-different-person");
    fetchTempAccessSession.mockResolvedValue(
      session({ participant: participant({ name: "Previous browser user" }) }),
    );
    openTempAccess.mockResolvedValue(
      session({ participant: participant({ name: "Invited Ingrid" }) }),
    );

    render(<TempAccessClient />);

    expect(
      await screen.findByText("You are responding as Invited Ingrid"),
    ).toBeInTheDocument();
    expect(openTempAccess).toHaveBeenCalledWith({
      code: "ABC123",
      invitationToken: "invite-for-a-different-person",
    });
    expect(fetchTempAccessSession).not.toHaveBeenCalled();
    expect(
      screen.queryByText("You are responding as Previous browser user"),
    ).not.toBeInTheDocument();
  });
});
