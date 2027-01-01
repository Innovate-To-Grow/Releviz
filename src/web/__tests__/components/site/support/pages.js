import { useAuth } from "@/components/auth/AuthContext";
import { route } from "@/__tests__/components/site/support/page-mocks";

export const resetPages = () => {
  jest.clearAllMocks();
  route.searchParams = new URLSearchParams();
  delete process.env.AMPLIFY_STATIC_EXPORT;
  delete process.env.NEXT_PUBLIC_RELEASE_SHA;
  useAuth.mockReturnValue({ user: null, loading: false, logout: jest.fn() });
};
