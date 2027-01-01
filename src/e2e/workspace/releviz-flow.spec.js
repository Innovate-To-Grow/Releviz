const { test, expect } = require("@playwright/test");
const { exerciseRosterCorrections } = require("../corrections/journey");
const {
  BACKEND_URL,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
} = require("../helpers/environment");
const { exerciseAccountLifecycle } = require("../management/account");
const { changePassedDeadline } = require("../management/deadline");
const { manageOrganizerEvents } = require("../management/journey");
const { exerciseTemporaryAccess } = require("../upgrade/journey");
const { exerciseScaledEvent } = require("../workflow/setup/journey");
const { addManagedPeople } = require("./managed");
const { claimResponse } = require("./ownership");

test.describe("Releviz account and scheduling flow", () => {
  test(
    "imports a roster, reviews and sends its invitation, shares one temporary response, and upgrades it in place",
    exerciseTemporaryAccess,
  );

  test(
    "adds people with no email of their own without inviting them",
    addManagedPeople,
  );

  test(
    "lets the organizer enter a schedule for an existing full account until that person responds",
    claimResponse,
  );

  test(
    "lets the organizer add themselves, fix a mistyped email, count one group alone, and remove someone",
    exerciseRosterCorrections,
  );

  test(
    "runs the scaled roster-to-calendar workflow and persists it to Postgres",
    exerciseScaledEvent,
  );

  test(
    "sends a passed response deadline straight to the field that fixes it",
    changePassedDeadline,
  );

  test(
    "edits, resets, duplicates, archives, and deletes organizer events",
    manageOrganizerEvents,
  );

  test(
    "recovers, secures, signs out, and deletes an account",
    exerciseAccountLifecycle,
  );
});

test.describe("Releviz admin", () => {
  test("renders the themed admin login and authenticated sidebar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BACKEND_URL}/admin/login/?next=/admin/`);
    await expect(page.locator(".login-box")).toBeVisible();
    await expect(page.locator("img.login-logo")).toHaveAttribute(
      "src",
      /releviz-mark\.png/,
    );
    await expect(page.getByText("Releviz Admin")).toBeVisible();
    // The login page opens on the email-code step; the password form lives
    // behind the alternate-mode link.
    await page
      .getByRole("link", { name: "Sign in with password instead" })
      .click();
    await page.locator("#id_email").fill(ADMIN_EMAIL);
    await page.locator("#id_password").fill(ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/admin\/$/);
    await expect(
      page
        .locator("#nav-sidebar-apps")
        .getByRole("heading", { name: "Scheduling" }),
    ).toBeVisible();
    await expect(
      page
        .locator("#nav-sidebar-apps")
        .getByRole("heading", { name: "Members & Authentication" }),
    ).toBeVisible();
    await expect(
      page.locator('[data-admin-theme-choice="dark"]').first(),
    ).toBeAttached();

    const sidebar = page.locator("#nav-sidebar-apps");
    const activeSidebarLinks = sidebar.locator("a.active");

    await sidebar.getByRole("link", { name: "AWS SES Providers" }).click();
    await expect(page).toHaveURL(/\/admin\/mail\/emailproviderconfig\/$/);
    await expect(activeSidebarLinks).toHaveCount(1);
    await expect(activeSidebarLinks).toHaveText("AWS SES Providers");

    const activeTabs = page.locator("#tabs-items a.active");
    await page
      .locator("#tabs-items")
      .getByRole("link", { name: "Email Logs" })
      .click();
    await expect(page).toHaveURL(/\/admin\/mail\/emailmessagelog\/$/);
    await expect(activeSidebarLinks).toHaveCount(1);
    await expect(activeSidebarLinks).toHaveText("AWS SES Providers");
    await expect(activeTabs).toHaveText("Email Logs");
  });
});
