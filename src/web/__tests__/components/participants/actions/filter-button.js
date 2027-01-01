import { screen } from "@testing-library/react";
export const filterButton = () =>
  screen.getByRole("button", { name: /^Filter/ });
