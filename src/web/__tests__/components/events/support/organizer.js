import { useAuth } from "@/components/auth/AuthContext";
import { route } from "@/__tests__/components/events/support/management-mocks";

const organizer = {
  id: "organizer-1",
  displayName: "Event Manager",
};

export const baseEvent = {
  code: "EVENT123",
  name: "Planning session",
  organizerUserId: organizer.id,
  startTime: "09:00",
  endTime: "10:00",
  slotMinutes: 30,
  days: [1, 2],
  mode: "inperson",
  location: "Room 4",
  participantViewPermission: "own_only",
  daySelectionType: "days_of_week",
  responseDeadline: "2026-08-20T17:00:00Z",
  timezone: "UTC",
  remindersEnabled: true,
  reminderHoursBefore: 24,
  status: "active",
  version: 3,
};

function authenticated() {
  useAuth.mockReturnValue({
    user: organizer,
    loading: false,
    getToken: jest.fn().mockResolvedValue("token"),
  });
}

export const resetOrganizer = () => {
  jest.resetAllMocks();
  route.searchParams = new URLSearchParams();
  authenticated();
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { randomUUID: jest.fn().mockReturnValue("request-key") },
  });
};
