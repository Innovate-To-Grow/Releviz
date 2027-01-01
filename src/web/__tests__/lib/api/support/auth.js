import { clearAuthSession } from "@/lib/api/config";

export const resetAuth = () => {
  localStorage.clear();
  sessionStorage.clear();
  clearAuthSession();
  global.fetch = jest.fn();
};
