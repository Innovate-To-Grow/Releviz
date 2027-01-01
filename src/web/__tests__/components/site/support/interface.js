import { route } from "@/__tests__/components/site/support/page-mocks";

export const resetInterface = () => {
  jest.clearAllMocks();
  route.searchParams = new URLSearchParams();
  window.history.replaceState({}, "", "/");
};
