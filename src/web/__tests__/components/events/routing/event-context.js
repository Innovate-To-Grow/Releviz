import { useAuth } from "@/components/auth/AuthContext";
import { route } from "@/__tests__/components/events/routing/route-mocks";

export const user = { id: "member-1", displayName: "Member" };

export const event = {
  code: "EVENT123",
  name: "Planning session",
  organizerUserId: "organizer-1",
  slotCount: 2,
};

export function auth(overrides = {}) {
  useAuth.mockReturnValue({
    user,
    loading: false,
    getToken: jest.fn().mockResolvedValue("token"),
    ...overrides,
  });
}

export const resetEventContext = () => {
  jest.resetAllMocks();
  route.searchParams = new URLSearchParams("code=EVENT123");
  auth();
  window.history.replaceState({}, "", "/event?code=EVENT123");
};
