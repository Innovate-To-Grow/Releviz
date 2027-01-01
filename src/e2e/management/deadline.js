const { expect } = require("@playwright/test");
const { registerAccount } = require("../helpers/account");
const { runBackendCommand } = require("../helpers/backend");
const { fillTextbox, selectOption } = require("../helpers/controls");
const { datetimeLocalHoursFromNow } = require("../helpers/events");

async function changePassedDeadline({ page }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;

  await registerAccount(page, `deadline-${runId}@example.com`, "Dana", "Due");
  await page.getByRole("link", { name: "Create New Event" }).click();
  await fillTextbox(page, "Event Name", `Deadline ${runId}`);
  await selectOption(page, "Event timezone", "UTC");
  await page.getByRole("button", { name: "Create Event" }).click();
  await page.waitForURL(/\/event\?code=/);
  const eventCode = new URL(page.url()).searchParams.get("code");
  expect(eventCode).toMatch(/^[A-Z0-9]+$/);

  // The deadline passes while the event is still active. Whole minutes,
  // like the form's own field, so saving other settings stays possible.
  runBackendCommand(
    "shell",
    "-c",
    `from datetime import timedelta
from django.utils import timezone
from apps.scheduling.models import Event
past = timezone.now().replace(second=0, microsecond=0) - timedelta(hours=2)
assert Event.objects.filter(code="${eventCode}").update(response_deadline=past) == 1`,
  );
  await page.reload();

  const lifecycle = page
    .getByRole("status")
    .filter({ hasText: "so people can no longer respond" });
  await expect(lifecycle).toBeVisible();
  await expect(page.locator("#organizer-overview")).toContainText(
    /Deadline .*UTC/,
  );
  const banner = page
    .locator("#organizer-roster")
    .getByRole("status")
    .filter({ hasText: "The response deadline (" });
  await expect(banner).toContainText(/\(.*UTC\) has passed/);

  // Either notice opens the settings with the deadline field ready to type
  // in; the deadline is a main setting, so Advanced options stay folded.
  const deadline = page.getByLabel("Response Deadline");
  await expect(deadline).toHaveCount(0);
  await banner.getByRole("button", { name: "Change deadline" }).click();
  await expect(deadline).toBeFocused();
  await expect(page.getByText("Uses the event timezone (UTC).")).toBeVisible();
  await expect(
    page.locator("details").filter({ hasText: "Advanced options" }),
  ).not.toHaveAttribute("open", "");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(deadline).toHaveCount(0);
  await lifecycle.getByRole("button", { name: "Change deadline" }).click();
  await expect(deadline).toBeFocused();

  await deadline.fill(datetimeLocalHoursFromNow(72));
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("This event is active and accepting responses."),
  ).toBeVisible();
  await expect(banner).toHaveCount(0);
  await expect(lifecycle).toHaveCount(0);
}

module.exports = { changePassedDeadline };
