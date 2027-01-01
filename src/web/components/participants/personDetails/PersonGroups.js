import AppButton from "@/components/ui/AppButton";

export function PersonGroups({
  groups,
  p,
  ids,
  draft,
  locked,
  pickerOpen,
  openGroupPicker,
}) {
  const groupName = (id) =>
    groups.find((group) => group.id === id)?.name ??
    p.groups?.find((group) => group.id === id)?.name ??
    `Group ${id}`;

  return (
    <section
      className="participants-person__section"
      aria-labelledby={`${ids}-groups`}
    >
      <h3 id={`${ids}-groups`} className="h6">
        Groups
      </h3>
      <ul className="participants-chips list-unstyled" aria-label="Groups">
        {draft.allGroups ? (
          <li>
            <span className="participants-chip participants-chip--static">
              Every group, including groups added later
            </span>
          </li>
        ) : draft.groupIds.length ? (
          draft.groupIds.map((id) => (
            <li key={id}>
              <span className="participants-chip participants-chip--static">
                {groupName(id)}
              </span>
            </li>
          ))
        ) : (
          <li className="small text-secondary">No group</li>
        )}
      </ul>
      <AppButton
        variant="text"
        size="sm"
        className="p-0"
        disabled={locked || pickerOpen}
        onClick={() => void openGroupPicker()}
      >
        + Add to group
      </AppButton>
    </section>
  );
}
