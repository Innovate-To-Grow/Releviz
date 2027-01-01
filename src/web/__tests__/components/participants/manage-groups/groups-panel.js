import { render, screen } from "@testing-library/react";
import ManageGroupsPanel from "@/components/participants/groups/ManageGroupsPanel";

export const design = {
  id: 1,
  name: "Design",
  count: 4,
  weight: 1,
  includedCount: 4,
};

export const sales = {
  id: 2,
  name: "Sales",
  count: 3,
  weight: null,
  includedCount: 1,
};

const empty = {
  id: 3,
  name: "Empty",
  count: 0,
  weight: null,
  includedCount: 0,
};

export function renderPanel(props = {}) {
  const handlers = {
    onSetWeight: jest.fn().mockResolvedValue(true),
    onSetIncluded: jest.fn().mockResolvedValue(true),
    onCountOnly: jest.fn().mockResolvedValue(true),
    onDelete: jest.fn().mockResolvedValue(true),
    onRename: jest.fn().mockResolvedValue(true),
    onCreate: jest.fn().mockResolvedValue(true),
    onSelectPeople: jest.fn(),
    onClose: jest.fn(),
    ...props,
  };
  const utils = render(
    <ManageGroupsPanel
      groups={[design, sales, empty]}
      ungrouped={{ count: 2, weight: 0.5, includedCount: 0 }}
      totals={{ total: 9 }}
      {...handlers}
    />,
  );
  return { ...handlers, unmount: utils.unmount };
}

// Rows are named by their group first, then their counts.

export const rowFor = (name) =>
  screen.getByRole("row", {
    name: (accessibleName) => accessibleName.startsWith(name),
  });

export const menuFor = (user, name) =>
  user.click(screen.getByRole("button", { name: `Actions for ${name}` }));
