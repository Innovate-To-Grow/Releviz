import { IconMenuButton } from "@/components/participants/controls/MenuButton";
import MixedCheckbox from "@/components/participants/controls/MixedCheckbox";
import { peopleCount } from "@/lib/roster/participants";
import {
  NO_GROUP,
  keyOf,
  countedText,
} from "@/components/participants/groupTable/groupState";
import { GroupName } from "@/components/participants/groupTable/GroupName";
import { GroupWeight } from "@/components/participants/groupTable/GroupWeight";

export function GroupTable({
  ungrouped,
  groups,
  busy,
  busyKey,
  rename,
  locked,
  weights,
  run,
  onSetIncluded,
  onSelectPeople,
  setConfirm,
}) {
  const noGroupRow = { id: null, name: "", ...ungrouped };
  const rows = [...groups, noGroupRow];

  return (
    <div className="table-shell">
      <div
        className="table-responsive"
        role="region"
        aria-label="Groups table"
        tabIndex={0}
      >
        <table className="table align-middle participants-groups-table">
          <caption className="visually-hidden">Groups</caption>
          <thead>
            <tr>
              <th scope="col">Group</th>
              <th scope="col">People</th>
              <th scope="col">Weight</th>
              <th scope="col">Counted</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((group) => {
              const named = group.id !== null;
              const label = named ? group.name : NO_GROUP;
              const key = keyOf(group);
              const empty = !group.count;

              const allCounted = !empty && group.includedCount === group.count;
              const mixedCounted =
                (!empty && group.includedCount === null) ||
                (group.includedCount > 0 && group.includedCount < group.count);
              return (
                <tr key={key} data-participants-group={key}>
                  <GroupName
                    group={group}
                    named={named}
                    label={label}
                    busy={busy}
                    busyKey={busyKey}
                    rename={rename}
                  />
                  <td className="text-nowrap">
                    {peopleCount(group.count || 0)}
                  </td>
                  <GroupWeight
                    group={group}
                    label={label}
                    locked={locked}
                    empty={empty}
                    weights={weights}
                  />
                  <td className="participants-groups-table__counted">
                    <div className="d-flex align-items-center gap-2">
                      <MixedCheckbox
                        className="form-check-input mt-0"
                        aria-label={`Count ${label} in the results`}
                        checked={allCounted}
                        mixed={mixedCounted}
                        disabled={locked || empty}
                        onChange={(event) => {
                          const next = event.target.checked;
                          void run(() => onSetIncluded(group, next));
                        }}
                      />
                      <span className="small text-secondary text-nowrap">
                        {countedText(group)}
                      </span>
                    </div>
                  </td>
                  <td className="participants-groups-table__actions">
                    {named && (
                      <IconMenuButton
                        ariaLabel={`Actions for ${group.name}`}
                        items={[
                          {
                            key: "select",
                            label: `Select these ${group.count || 0} people`,
                            disabled: empty,
                            onSelect: () => onSelectPeople?.(group),
                          },
                          {
                            key: "rename",
                            label: "Rename",
                            hidden: Boolean(group.isAll),
                            disabled: locked,
                            onSelect: () => rename.startRename(group),
                          },
                          {
                            key: "count-only",
                            label: "Count only this group…",
                            disabled: locked || empty,
                            onSelect: () =>
                              setConfirm({ type: "countOnly", group }),
                          },
                          {
                            key: "delete",
                            label: "Delete group…",
                            danger: true,
                            hidden: Boolean(group.isAll),
                            disabled: locked,
                            onSelect: () =>
                              setConfirm({ type: "delete", group }),
                          },
                        ]}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
