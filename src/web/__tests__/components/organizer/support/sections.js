import { screen, within } from "@testing-library/react";

export function expectSectionNavigation() {
  // Event facts first, then the calendar picker with its confirmation step
  // inside it, then the roster that feeds them.
  const sectionIds = [
    "organizer-overview",
    "organizer-results",
    "organizer-roster",
  ];
  const labels = ["Overview", "Time Table", "Participants"];

  labels.forEach((label, index) => {
    expect(document.getElementById(sectionIds[index])).toHaveAccessibleName(
      label,
    );
  });
  const sectionNav = screen.getByRole("navigation", {
    name: "Workspace sections",
  });
  const sectionLinks = within(sectionNav).getAllByRole("link");
  expect(sectionLinks).toHaveLength(sectionIds.length);
  labels.forEach((label, index) => {
    expect(sectionLinks[index]).toHaveAccessibleName(label);
    expect(sectionLinks[index]).toHaveAttribute(
      "href",
      `#${sectionIds[index]}`,
    );
    expect(sectionLinks[index]).not.toHaveAttribute("aria-current");
  });
  expect(
    Array.from(document.querySelectorAll(".organizer-workspace-section")).map(
      (section) => section.id,
    ),
  ).toEqual(sectionIds);
  expect(
    Array.from(
      document.querySelector(".organizer-workspace-sections").children,
    ).map((section) => section.id),
  ).toEqual(sectionIds);
  expect(
    screen.getByRole("grid", { name: /Meeting time calendar/ }),
  ).toBeInTheDocument();
  expect(screen.queryAllByRole("tab")).toHaveLength(0);
  expect(screen.queryAllByRole("tabpanel")).toHaveLength(0);

  const workspaceActions = screen.getByRole("group", {
    name: "Workspace actions",
  });
  expect(
    within(workspaceActions).getByRole("region", {
      name: "Event controls",
    }),
  ).toBeInTheDocument();
  // The workspace keeps itself current: nothing on the page refreshes it
  // by hand.
  expect(
    screen.queryByRole("button", { name: /refresh/i }),
  ).not.toBeInTheDocument();
}

export function expectCalendarAndOverview() {
  // Finalize lives inside the Time Table section, as a step under the
  // calendar that stays closed until a time is picked.
  const resultsSection = document.getElementById("organizer-results");
  expect(resultsSection).toContainElement(
    document.getElementById("organizer-finalize"),
  );
  expect(
    within(resultsSection).getByRole("heading", {
      level: 4,
      name: "Finalize",
    }),
  ).toBeInTheDocument();
  expect(document.getElementById("organizer-finalize")).not.toHaveAttribute(
    "open",
  );

  const overviewSection = document.getElementById("organizer-overview");
  expect(overviewSection).toHaveAccessibleName("Overview");
  expect(
    within(overviewSection).getByRole("heading", {
      level: 3,
      name: "Overview",
    }),
  ).toBeInTheDocument();
  expect(
    within(overviewSection).getByRole("button", { name: "Edit event" }),
  ).toBeEnabled();
  expect(
    within(overviewSection).queryByRole("link", { name: "Edit event" }),
  ).not.toBeInTheDocument();
  // The blocked-times step belongs to the Time Table, not the Overview. It
  // starts closed, and its paint surface is the meeting calendar itself:
  // one grid, no second "Blocked times" grid.
  const blockedTimes = resultsSection.querySelector(
    "details.organizer-blocked-times",
  );
  expect(blockedTimes).not.toHaveAttribute("open");
  expect(within(resultsSection).getAllByRole("grid")).toHaveLength(1);
  expect(
    screen.queryByRole("grid", { name: "Blocked times" }),
  ).not.toBeInTheDocument();
  // Its tools appear only while it is open.
  expect(
    screen.queryByRole("region", { name: "Blocked times tools" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Save blocked times" }),
  ).not.toBeInTheDocument();
  expect(
    within(overviewSection).queryByRole("heading", {
      name: "Blocked times",
    }),
  ).not.toBeInTheDocument();
  expect(
    within(overviewSection).getByRole("button", {
      name: "Show all details",
    }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    within(overviewSection).queryByText("Availability interval"),
  ).not.toBeInTheDocument();
  expect(
    within(overviewSection).queryByRole("region", {
      name: "Event controls",
    }),
  ).not.toBeInTheDocument();
  expect(
    within(overviewSection).queryByRole("button", {
      name: "Queue reminders",
    }),
  ).not.toBeInTheDocument();

  return overviewSection;
}
