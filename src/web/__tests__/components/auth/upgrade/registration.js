import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  route,
  fetchTempAccessSession,
  startTemporaryUpgradeRegistration,
  verifySignup,
} from "@/__tests__/components/auth/upgrade/signup-mocks";

export const resetRegistration = () => {
  jest.clearAllMocks();
  route.searchParams = new URLSearchParams(
    "upgrade=temporary&code=ABC123&next=%2Fevent%3Fcode%3DABC123",
  );
  fetchTempAccessSession.mockResolvedValue({ email: "temp@example.com" });
  startTemporaryUpgradeRegistration.mockResolvedValue({});
  verifySignup.mockResolvedValue({});
};

export async function fillDetails() {
  await screen.findByDisplayValue("temp@example.com");
  await userEvent.type(screen.getByLabelText("First name"), "Taylor");
  await userEvent.type(screen.getByLabelText("Last name"), "Temp");
  await userEvent.type(screen.getByLabelText("Password"), "password123");
}
