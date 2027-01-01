import { clearAuthSession } from "@/lib/api/config";

export const resetSession = () => {
  jest.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  clearAuthSession();
  global.fetch = jest.fn();
};
