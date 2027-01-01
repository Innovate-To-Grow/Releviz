const { expect } = require("@playwright/test");
const { apiJson } = require("../helpers/events");

const updateRoutePattern = /\/events\/participants\/update\?/;

// A participant's own response as the API reports it (the caller is not the
// organizer, so the payload carries their schedule and nobody else's).
async function ownResponse(request, token, eventCode) {
  const state = await apiJson(
    request,
    "GET",
    `/events/participants?code=${eventCode}`,
    token,
  );
  expect(state.response.status()).toBe(200);
  expect(state.payload.participants).toHaveLength(1);
  return state.payload.participants[0];
}

// Autosave PUTs the response ~700ms after a change; resolve once the server
// has accepted one.
function waitForAutosave(page) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      updateRoutePattern.test(response.url()) &&
      response.ok(),
  );
}

function selectedCells(grid) {
  return grid.locator("[role='gridcell'][data-cell-idx][aria-selected='true']");
}

function unselectedCells(grid) {
  return grid.locator(
    "[role='gridcell'][data-cell-idx][aria-selected='false']",
  );
}

module.exports = {
  ownResponse,
  selectedCells,
  unselectedCells,
  waitForAutosave,
};
