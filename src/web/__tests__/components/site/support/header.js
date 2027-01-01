import useAutosaveNavigationGuard from "@/components/availability/useAutosaveNavigationGuard";
import { useAuth } from "@/components/auth/AuthContext";

export function PendingDraftGuard({
  flush,
  hasPending = () => true,
  pending = true,
}) {
  useAutosaveNavigationGuard({ hasPending, flush, pending });
  return null;
}

export const resetHeader = () => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({
    user: { displayName: "Prachi", email: "prachi@example.com" },
    loading: false,
    logout: jest.fn(),
  });
};
