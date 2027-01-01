/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import {
  LiveSyncStatus,
  OrganizerHeader,
} from "@/components/organizer/OrganizerPanels";
import {
  resetPanel,
  baseEvent,
} from "@/__tests__/components/results/support/panel";

beforeEach(resetPanel);

test("organizer header has no refresh control and keeps lifecycle controls", () => {
  render(
    <OrganizerHeader
      event={baseEvent}
      controls={<button type="button">Lifecycle action</button>}
    />,
  );

  expect(
    screen.getByRole("heading", {
      level: 2,
      name: "Scale event",
    }),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Manage participants and find the best meeting time."),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByLabelText("Event status: Active"),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("UTC timezone")).not.toBeInTheDocument();
  expect(screen.queryByText("60-minute meeting")).not.toBeInTheDocument();

  // The workspace keeps itself current, so the only actions are the
  // lifecycle controls it is handed.
  const actions = screen.getByRole("group", { name: "Workspace actions" });
  expect(within(actions).getAllByRole("button")).toEqual([
    within(actions).getByRole("button", { name: "Lifecycle action" }),
  ]);
  expect(
    screen.queryByRole("button", { name: /refresh/i }),
  ).not.toBeInTheDocument();
});

test("organizer header states whether new responses are loading on their own", () => {
  const { rerender } = render(<OrganizerHeader event={baseEvent} />);
  // Not syncing (the event is not active): no live line at all.
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.queryByText("Live")).not.toBeInTheDocument();

  rerender(
    <OrganizerHeader event={baseEvent} live={{ error: "", updatedAt: null }} />,
  );
  expect(screen.getByText("Live")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "New responses load automatically.",
  );
  expect(screen.queryByText(/^Updated /)).not.toBeInTheDocument();

  // The last time the workspace changed because of a sync sits outside the
  // announced status text, as a machine-readable time.
  const updatedAt = Date.parse("2026-08-20T08:05:00Z");
  rerender(
    <OrganizerHeader event={baseEvent} live={{ error: "", updatedAt }} />,
  );
  const stamp = screen.getByText(/^Updated /);
  expect(stamp.tagName).toBe("TIME");
  expect(stamp).toHaveAttribute("dateTime", "2026-08-20T08:05:00.000Z");
  expect(stamp).toHaveTextContent(
    `Updated ${new Date(updatedAt).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    })}`,
  );
  expect(screen.getByRole("status")).not.toHaveTextContent("Updated");

  rerender(
    <OrganizerHeader
      event={baseEvent}
      live={{
        error: "New responses could not be loaded automatically (offline).",
        updatedAt,
      }}
    />,
  );
  expect(screen.getByText("Live updates paused")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "New responses could not be loaded automatically (offline). Retrying automatically.",
  );
  expect(screen.getByText(/^Updated /)).toBeInTheDocument();

  expect(
    render(<LiveSyncStatus live={null} />).container,
  ).toBeEmptyDOMElement();
});

test("organizer header keeps live sync on with nothing to switch it off", () => {
  render(
    <OrganizerHeader event={baseEvent} live={{ error: "", updatedAt: null }} />,
  );
  expect(screen.getByText("Live")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "New responses load automatically.",
  );
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  expect(screen.queryByText("Auto-refresh off")).not.toBeInTheDocument();
});
