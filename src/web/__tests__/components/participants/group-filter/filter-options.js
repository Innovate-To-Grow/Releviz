import { useState } from "react";
import { fireEvent, render } from "@testing-library/react";
import GroupFilterButton from "@/components/participants/groups/GroupFilterButton";

export const groups = [
  { id: 1, name: "Design", count: 4 },
  { id: 2, name: "Engineering", count: 6 },
];

export function renderButton(props = {}) {
  const handlers = {
    onChange: jest.fn(),
    onNewGroup: jest.fn(),
    onManageGroups: jest.fn(),
  };
  render(
    <GroupFilterButton
      groups={groups}
      everyoneCount={12}
      noGroupCount={2}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

export function Controlled({ onChange, ...props }) {
  const [value, setValue] = useState("");
  return (
    <GroupFilterButton
      groups={groups}
      everyoneCount={12}
      noGroupCount={2}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      {...props}
    />
  );
}

// Browsers move the check with the arrow keys by clicking the next radio
// while the key is still down; jsdom leaves that sequence to the test.

export function arrowTo(from, to) {
  fireEvent.keyDown(from, { key: "ArrowDown" });
  fireEvent.click(to);
  fireEvent.keyUp(to, { key: "ArrowDown" });
}
