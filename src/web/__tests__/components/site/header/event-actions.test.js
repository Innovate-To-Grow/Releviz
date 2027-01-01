/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { act, fireEvent, render, screen } from "@testing-library/react";
import EventHeader from "@/components/event/EventHeader";
import { resetHeader } from "@/__tests__/components/site/support/header";

describe("role-aware headers", () => {
  beforeEach(resetHeader);

  test("EventHeader shows event identity, role, and dashboard navigation", () => {
    const { container, rerender } = render(
      <EventHeader eventName="Team Sync" eventCode="ABC12345" isOrganizer />,
    );

    expect(screen.getByText("Team Sync")).toBeInTheDocument();
    const actions = container.querySelector(".event-header-actions");
    expect(actions).toHaveClass("d-flex");
    expect(actions).not.toHaveClass("flex-shrink-0");
    expect(screen.getByText("#ABC12345")).toBeInTheDocument();
    expect(screen.getByText("Organizer")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Prachi" }));
    expect(
      screen.getByRole("menuitem", { name: "My Dashboard" }),
    ).toHaveAttribute("href", "/dashboard");

    rerender(
      <EventHeader
        eventName="Team Sync"
        eventCode="ABC12345"
        isOrganizer={false}
      />,
    );
    expect(screen.getByText("Participant")).toBeInTheDocument();
  });

  test("EventHeader copies the share link and falls back when the clipboard is unavailable", async () => {
    jest.useFakeTimers();
    const writeText = jest.fn().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    try {
      const { rerender } = render(
        <EventHeader eventName="Team Sync" eventCode="ABC12345" />,
      );
      // Without a role the badge is omitted entirely.
      expect(screen.queryByText("Organizer")).not.toBeInTheDocument();
      expect(screen.queryByText("Participant")).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: "Copy share link" }),
        );
      });
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/event?code=ABC12345`,
      );
      expect(
        screen.getByRole("button", { name: "Link copied" }),
      ).toBeInTheDocument();
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(
        screen.getByRole("button", { name: "Copy share link" }),
      ).toBeInTheDocument();

      // A rejected clipboard write copies through a temporary input instead.
      writeText.mockRejectedValueOnce(new Error("denied"));
      const execCommand = jest.fn().mockReturnValue(true);
      document.execCommand = execCommand;
      rerender(<EventHeader eventName="Team Sync" isOrganizer={false} />);
      expect(screen.queryByText(/^#/)).not.toBeInTheDocument();
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: "Copy share link" }),
        );
      });
      expect(execCommand).toHaveBeenCalledWith("copy");
      expect(
        screen.getByRole("button", { name: "Link copied" }),
      ).toBeInTheDocument();
      expect(document.querySelector("body > input")).toBeNull();
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(
        screen.getByRole("button", { name: "Copy share link" }),
      ).toBeInTheDocument();
    } finally {
      delete document.execCommand;
      delete navigator.clipboard;
      jest.useRealTimers();
    }
  });
});
