import { render } from "@testing-library/react";
import { useAuth } from "@/components/auth/AuthContext";
import EventContext from "@/components/event/EventContext";
import ParticipantView from "@/components/schedule/ParticipantView";
import { fetchCurrentParticipant, joinEvent } from "@/lib/api/participants";
import { fetchEventResults } from "@/lib/api/events";
import {
  member,
  baseEvent,
} from "@/__tests__/components/response/support/availability";

export function auth(user = member, loading = false) {
  useAuth.mockReturnValue({
    user,
    loading,
    getToken: jest.fn().mockResolvedValue("token"),
  });
}

export function participant(id, userId, name, overrides = {}) {
  return {
    id,
    user_id: userId,
    name,
    availabilityInperson: [0, 0],
    availabilityVirtual: [0, 0],
    submitted: false,
    hidden: 0,
    sort_order: 0,
    group_name: "",
    version: 1,
    ...overrides,
  };
}

export function renderParticipant(event = baseEvent, context = {}) {
  return render(
    <EventContext.Provider value={{ event, numSlots: 2, ...context }}>
      <ParticipantView />
    </EventContext.Provider>,
  );
}

export const resetParticipant = () => {
  jest.resetAllMocks();
  auth();
  fetchEventResults.mockRejectedValue(new Error("Not available yet"));
  fetchCurrentParticipant.mockResolvedValue({
    participant: null,
    scheduleDataIncluded: false,
  });
  joinEvent.mockResolvedValue({
    participant: participant("mine", member.id, member.displayName),
  });
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { randomUUID: jest.fn().mockReturnValue("request-key") },
  });
};
