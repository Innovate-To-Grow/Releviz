import { screen } from "@testing-library/react";

export function items(overrides = {}) {
  return [
    { key: "one", label: "First", onSelect: jest.fn(), ...overrides.one },
    {
      key: "two",
      label: "Second",
      description: "More about it",
      onSelect: jest.fn(),
      ...overrides.two,
    },
    {
      key: "three",
      label: "Third",
      danger: true,
      onSelect: jest.fn(),
      ...overrides.three,
    },
  ];
}

export const trigger = (name = "Open menu") =>
  screen.getByRole("button", { name });
