import { SearchIcon } from "@/components/ui/icons";
import {
  FilterButton,
  FilterChips,
} from "@/components/participants/actions/FilterPopover";
import GroupFilterButton from "@/components/participants/groups/GroupFilterButton";

export function RosterFilters({
  summaryState,
  query,
  picker,
  management,
  dialogs,
}) {
  const { showToolbar, total, chips } = summaryState;
  const {
    searchInput,
    setSearchInput,
    group,
    applyFilters,
    submitted,
    invitationStatus,
    included,
    removeChip,
    clearFilters,
  } = query;
  const { namedGroups, groupRows } = picker;
  const { openNewGroup } = management;
  const { setOpenPanel } = dialogs;

  return (
    <>
      {" "}
      {showToolbar && (
        <div
          className="participants-toolbar"
          role="search"
          aria-label="Participant filters"
        >
          <div className="input-group participants-toolbar__search">
            <span className="input-group-text" aria-hidden="true">
              <SearchIcon />
            </span>
            <input
              type="search"
              className="form-control"
              aria-label="Search participants"
              placeholder="Search name, email, phone or group"
              value={searchInput}
              onChange={(changeEvent) =>
                setSearchInput(changeEvent.target.value)
              }
            />
          </div>
          <GroupFilterButton
            value={group}
            groups={namedGroups}
            everyoneCount={total}
            noGroupCount={groupRows.ungrouped.count}
            onChange={(value) => applyFilters({ group: value })}
            onNewGroup={openNewGroup}
            onManageGroups={() => setOpenPanel({ type: "groups" })}
          />
          <FilterButton
            value={{ submitted, invitationStatus, included }}
            onChange={(next) => applyFilters(next)}
          />
        </div>
      )}
      {showToolbar && (
        <FilterChips
          chips={chips}
          onRemove={removeChip}
          onClearAll={clearFilters}
        />
      )}
    </>
  );
}
