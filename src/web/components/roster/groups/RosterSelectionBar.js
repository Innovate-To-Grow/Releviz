import SelectionBar from "@/components/participants/actions/SelectionBar";
import { formatWeight, peopleCount } from "@/lib/roster/participants";

export function RosterSelectionBar({
  selection,
  query,
  bulk,
  access,
  invitations,
  picker,
}) {
  const { selectedCount, notOnPage, selectionSelector } = selection;
  const { selectAllMode, clearSelection } = query;
  const { bulkBusy, runSelectionBulk } = bulk;
  const { mutable } = access;
  const { openSendDialog } = invitations;
  const { openSelectionGroupPicker } = picker;

  return (
    <>
      {" "}
      {selectedCount > 0 && (
        <SelectionBar
          count={selectedCount}
          mode={selectAllMode ? "all" : "page"}
          notOnPage={selectAllMode ? 0 : notOnPage}
          busy={bulkBusy}
          readOnly={!mutable}
          onClear={clearSelection}
          onSendInvitation={() =>
            openSendDialog(selectionSelector(), { clearSelection: true })
          }
          onGroups={openSelectionGroupPicker}
          onSetWeight={(weight) =>
            runSelectionBulk(
              { weight },
              (count) =>
                `Set weight ${formatWeight(weight)} for ${peopleCount(count)}.`,
            )
          }
          onCountIn={() =>
            runSelectionBulk(
              { included: true },
              (count) => `${peopleCount(count)} now count in the results.`,
            )
          }
          onLeaveOut={() =>
            runSelectionBulk(
              { included: false },
              (count) => `Left ${peopleCount(count)} out of the results.`,
            )
          }
        />
      )}
    </>
  );
}
