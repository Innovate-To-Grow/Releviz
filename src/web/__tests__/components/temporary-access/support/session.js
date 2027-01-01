import {
  fetchTempAccessSession,
  logoutTempAccess,
  openTempAccess,
  updateTempAccessParticipant,
} from "@/lib/api/tempAccess";
import { navigateTo } from "@/lib/shared/navigation";
import { route } from "@/__tests__/components/temporary-access/support/session-mocks";
import {
  session,
  participant,
} from "@/__tests__/components/temporary-access/support/temporary-event";

export const resetSession = () => {
  jest.useRealTimers();
  jest.clearAllMocks();
  fetchTempAccessSession.mockReset();
  logoutTempAccess.mockReset();
  openTempAccess.mockReset();
  updateTempAccessParticipant.mockReset();
  navigateTo.mockReset();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/temp-access");
  route.searchParams = new URLSearchParams("code=ABC123");
  fetchTempAccessSession.mockResolvedValue(session());
  openTempAccess.mockResolvedValue(session());
  logoutTempAccess.mockResolvedValue({});
  updateTempAccessParticipant.mockImplementation(async (_code, payload) => ({
    participant: participant({
      availabilityInperson: payload.availabilityInperson || [0, 0],
      availabilityVirtual: payload.availabilityVirtual || [0, 0],
      submitted: Boolean(payload.submitted),
      version: 2,
    }),
  }));
};

export const restoreSession = () => {
  jest.useRealTimers();
};
