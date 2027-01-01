const { expect } = require("@playwright/test");
const { readParticipant } = require("./participant");

function holdAutosave() {
  const started = Promise.withResolvers();
  const resumed = Promise.withResolvers();
  async function hold(route) {
    if (route.request().method() === "PUT") {
      started.resolve();
      await resumed.promise;
    }
    await route.continue();
  }
  return { started: started.promise, release: resumed.resolve, hold };
}

async function holdAutosaveOnLink({ response, fixture, attendee, request }) {
  const { availabilityGrid, cell, arrowTargetIndex, participantSession } =
    response;
  const { eventDefinition, eventCode } = fixture;
  const { participantPage } = attendee;

  const updateRoutePattern = /\/events\/participants\/update\?.*/;
  await expect(
    availabilityGrid.locator("[role='gridcell'][tabindex='0']"),
  ).toHaveCount(1);
  await cell(eventDefinition.slotGroups[0].slots[0].index).focus();
  await participantPage.keyboard.press("ArrowRight");
  await expect(cell(arrowTargetIndex)).toBeFocused();

  const {
    started: navigationAutosaveStarted,
    release: releaseNavigationAutosave,
    hold: holdNavigationAutosave,
  } = holdAutosave();
  await participantPage.route(updateRoutePattern, holdNavigationAutosave);
  await participantPage.getByRole("button", { name: "Mark all Busy" }).click();
  const leaveSchedule = participantPage
    .getByRole("link", { name: "Releviz home" })
    .click();
  await navigationAutosaveStarted;
  expect(new URL(participantPage.url()).pathname).toBe("/event");
  releaseNavigationAutosave();
  await leaveSchedule;
  await expect(participantPage).toHaveURL(/\/$/);
  await participantPage.unroute(updateRoutePattern, holdNavigationAutosave);
  const currentParticipant = await readParticipant(
    request,
    eventCode,
    participantSession,
  );
  expect(
    currentParticipant.availabilityInperson.every((value) => value === 0),
  ).toBe(true);
  await participantPage.goto(`/event?code=${eventCode}`);
  await expect(
    participantPage.getByText(/Welcome, Pat Participant/),
  ).toBeVisible();

  return { updateRoutePattern };
}

async function holdAutosaveOnBack({
  attendee,
  navigation,
  request,
  fixture,
  response,
}) {
  const { participantPage } = attendee;
  const { updateRoutePattern } = navigation;
  const { eventCode } = fixture;
  const { participantSession } = response;

  const {
    started: backAutosaveStarted,
    release: releaseBackAutosave,
    hold: holdBackAutosave,
  } = holdAutosave();
  await participantPage.route(updateRoutePattern, holdBackAutosave);
  await participantPage
    .getByRole("button", { name: "Apply Available to all" })
    .click();
  const backNavigation = participantPage.goBack();
  await backAutosaveStarted;
  expect(new URL(participantPage.url()).pathname).toBe("/event");
  releaseBackAutosave();
  await backNavigation;
  await expect(participantPage).toHaveURL(/\/$/);
  await participantPage.unroute(updateRoutePattern, holdBackAutosave);
  const currentParticipant = await readParticipant(
    request,
    eventCode,
    participantSession,
  );
  expect(
    currentParticipant.availabilityInperson.every((value) => value === 1),
  ).toBe(true);
  await participantPage.goto(`/event?code=${eventCode}`);
  await expect(
    participantPage.getByText(/Welcome, Pat Participant/),
  ).toBeVisible();
}

module.exports = { holdAutosaveOnBack, holdAutosaveOnLink };
