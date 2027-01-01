const { test, expect } = require("@playwright/test");
const { expectAccessible } = require("../helpers/accessibility");
const { expectNoHorizontalScroll } = require("./overflow");
const { reviewEmailOnPhone } = require("./phone-email");
const { registerAccount, readSession } = require("../helpers/account");
const { openBlockedTimes } = require("../helpers/controls");
const { createEvent } = require("../helpers/events");

test.use({ viewport: { width: 320, height: 720 } });

test.describe("automated accessibility baseline", () => {
  test("public entry pages meet WCAG A/AA checks at 320px", async ({
    page,
  }) => {
    for (const [path, heading] of [
      ["/", "Find a time that works for everyone."],
      // Both entry points render the same sign-in panel in email-code mode.
      ["/login", "Welcome to Releviz"],
      ["/signup", "Welcome to Releviz"],
      ["/recover", "Recover your account"],
      ["/privacy", "Privacy notice"],
      ["/terms", "Terms of service"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await expectAccessible(page, path);
      const horizontalOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(
        horizontalOverflow,
        `${path} must not overflow a 320px viewport`,
      ).toBeFalsy();
    }
  });

  test("keyboard focus reaches the login form with a visible indicator", async ({
    page,
  }) => {
    await page.goto("/login");
    const email = page.getByLabel("Email");

    for (let attempt = 0; attempt < 12; attempt += 1) {
      if (await email.evaluate((element) => element === document.activeElement))
        break;
      await page.keyboard.press("Tab");
    }

    await expect(email).toBeFocused();
    const focusIndicator = await email.evaluate((element) => {
      const style = window.getComputedStyle(element);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        boxShadow: style.boxShadow,
      };
    });
    expect(
      focusIndicator.outlineStyle !== "none" ||
        focusIndicator.outlineWidth !== "0px" ||
        focusIndicator.boxShadow !== "none",
    ).toBeTruthy();
  });

  test.describe("organizer workspace at phone width", () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

    test("organizer event workspace does not scroll horizontally with a long display name", async ({
      page,
      request,
    }) => {
      const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
      await registerAccount(
        page,
        `workspace-width-${runId}@example.com`,
        "QA0917",
        "Organizer Updated Longname",
      );
      const token = (await readSession(page)).access;
      const event = await createEvent(request, token, {
        name: `Workspace width ${runId}`,
      });

      await page.goto(`/event?code=${event.code}`);
      await expect(
        page.getByRole("button", { name: "Copy share link" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "QA0917 Organizer Updated Longname" }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Workspace sections" }),
      ).toBeVisible();
      // The roster is the last section to finish loading; wait for it so the
      // whole workspace is measured.
      await expect(
        page.getByRole("heading", { name: "No participants yet" }),
      ).toBeVisible();

      await expectNoHorizontalScroll(page, "organizer workspace at 375px");
      await expectAccessible(page, "organizer workspace at 375px");

      // Painting blocked times on the calendar at phone width: the step opens
      // without widening the page, a tap paints, and the page stays clean.
      await openBlockedTimes(page);
      await expect(
        page.getByRole("grid", { name: /marking blocked times$/ }),
      ).toBeVisible();
      await expectNoHorizontalScroll(
        page,
        "organizer workspace at 375px while painting",
      );
      // Pin the cell by index: once painted it no longer matches an "open"
      // locator.
      const firstOpenIndex = await page
        .locator('[data-blocked-paint="false"]')
        .first()
        .getAttribute("data-cell-idx");
      const tappedCell = page.locator(`[data-cell-idx="${firstOpenIndex}"]`);
      await tappedCell.scrollIntoViewIfNeeded();
      const cellBox = await tappedCell.boundingBox();
      await page.touchscreen.tap(
        cellBox.x + cellBox.width / 2,
        cellBox.y + cellBox.height / 2,
      );
      await expect(tappedCell).toHaveAttribute("data-blocked-paint", "true");
      await expectAccessible(
        page,
        "organizer workspace at 375px, marking blocked times",
      );
    });

    test(
      "email review and confirmation fit a phone and meet WCAG A/AA checks",
      reviewEmailOnPhone,
    );
  });
});
