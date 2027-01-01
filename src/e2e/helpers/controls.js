const { expect } = require("@playwright/test");

async function fillTextbox(page, name, value) {
  await page.getByRole("textbox", { name }).fill(value);
}

// Event settings use native <select> controls, so the value is chosen by its
// visible option label. Most of them use the label as the value (timezones);
// pass `expectedValue` for a select whose option values differ from their
// labels.
async function selectOption(
  page,
  name,
  optionName,
  expectedValue = optionName,
) {
  const select = page.getByRole("combobox", { name });
  await select.selectOption({ label: optionName });
  await expect(select).toHaveValue(expectedValue);
}

async function expandAdvancedOptions(page) {
  const panel = page.locator("details").filter({ hasText: "Advanced options" });
  await panel.locator("summary").click();
  await expect(panel).toHaveAttribute("open", "");
}

// The recommended times are a collapsed list inside the Finalize step; open
// Finalize first, then the list (the calendar outlines the recommended times
// only while the list is open).
async function openRecommendedTimes(page) {
  const finalize = page.locator("details#organizer-finalize");
  if ((await finalize.getAttribute("open")) === null) {
    await finalize.locator("> summary").click();
  }
  await expect(finalize).toHaveAttribute("open", "");
  const details = page.locator("details.organizer-recommended-times");
  if ((await details.getAttribute("open")) === null) {
    await details.locator("> summary").click();
  }
  await expect(details).toHaveAttribute("open", "");
}

// The Blocked times step under the calendar starts closed; while it is open
// the meeting calendar is the paint surface for blocked times.
async function openBlockedTimes(page) {
  const details = page.locator("details.organizer-blocked-times");
  if ((await details.getAttribute("open")) === null) {
    await details.locator("summary").click();
  }
  await expect(details).toHaveAttribute("open", "");
}

async function closeBlockedTimes(page) {
  const details = page.locator("details.organizer-blocked-times");
  if ((await details.getAttribute("open")) !== null) {
    await details.locator("summary").click();
  }
  await expect(details).not.toHaveAttribute("open", "");
}

module.exports = {
  closeBlockedTimes,
  expandAdvancedOptions,
  fillTextbox,
  openBlockedTimes,
  openRecommendedTimes,
  selectOption,
};
