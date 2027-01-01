import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import EventContext from "@/components/event/EventContext";
import OrganizerScaleView from "@/components/schedule/OrganizerScaleView";
import { event } from "@/__tests__/components/organizer/support/event";

export function renderView(setEvent = jest.fn(), currentEvent = event) {
  return {
    setEvent,
    ...render(
      <EventContext.Provider
        value={{ event: currentEvent, setEvent, numSlots: 2 }}
      >
        <OrganizerScaleView />
      </EventContext.Provider>,
    ),
  };
}

// Stores the event like the page does, so lifecycle and finalization
// responses re-render the whole workspace.

export function StatefulWorkspace({ initialEvent }) {
  const [currentEvent, setEvent] = useState(initialEvent);
  return (
    <EventContext.Provider
      value={{ event: currentEvent, setEvent, numSlots: 2 }}
    >
      <OrganizerScaleView />
    </EventContext.Provider>
  );
}

// Opens the Add a person side panel from the Participants header.

export async function openAddPersonPanel() {
  await screen.findByText("Ada Faculty");
  const rosterSection = document.getElementById("organizer-roster");
  await userEvent.click(
    within(rosterSection).getByRole("button", { name: "+ Add person" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Add a person" });
  return {
    section: rosterSection,
    dialog,
    name: within(dialog).getByRole("textbox", { name: /^Full name/ }),
    email: within(dialog).getByRole("textbox", { name: /^Email/ }),
    submit: within(dialog).getByRole("button", { name: "Add" }),
    send: within(dialog).getByRole("button", {
      name: "Add and send invitation",
    }),
  };
}
