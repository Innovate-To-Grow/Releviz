/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  commitRosterImport,
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  pasteAndContinue,
  isBefore,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  importRecord,
  httpError,
  rowsResponse,
  importRow,
} from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("reports source, row, page and commit failures at the top of the step, with the server's 409 wording", async () => {
  const record = importRecord({ id: "import-4" });
  createRosterImport
    .mockRejectedValueOnce(httpError("The response deadline has passed.", 409))
    .mockResolvedValue({ import: record });
  configureRosterImport
    .mockResolvedValueOnce({ import: record })
    .mockRejectedValueOnce(new Error("row failed"));
  fetchRosterImportRows
    .mockResolvedValueOnce(
      rowsResponse(record, [importRow()], {
        page: 1,
        pageSize: 50,
        total: 60,
        pages: 2,
      }),
    )
    .mockRejectedValueOnce(new Error("page failed"));
  const closedEvent = { code: "IMPORT1", status: "closed" };
  commitRosterImport.mockRejectedValueOnce(
    httpError("Responses cannot change while the event is closed.", 409, {
      code: "event_not_active",
      event: closedEvent,
    }),
  );
  const onEventChange = jest.fn();
  renderWizard({ onEventChange });

  await pasteAndContinue();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The response deadline has passed.",
  );
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  await userEvent.click(
    await screen.findByRole("button", { name: "Preview rows" }),
  );
  const region = await screen.findByRole("region", {
    name: "Imported rows awaiting review",
  });

  const name = screen.getByLabelText("Name for row 2");
  fireEvent.change(name, { target: { value: "Grace" } });
  fireEvent.blur(name);
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("row failed");
  expect(isBefore(alert, region)).toBe(true);
  await waitFor(() => expect(name).toHaveValue("Ada"));

  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("page failed");

  await userEvent.click(
    screen.getByRole("button", { name: "Import 1 person" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Responses cannot change while the event is closed.",
  );
  expect(onEventChange).toHaveBeenCalledWith(closedEvent);
  expect(screen.getByRole("button", { name: "Import 1 person" })).toBeEnabled();
});
