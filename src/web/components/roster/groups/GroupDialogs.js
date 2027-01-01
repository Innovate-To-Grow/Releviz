import AppButton from "@/components/ui/AppButton";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import FormField from "@/components/ui/FormField";
import Modal from "@/components/ui/Modal";
import GroupPicker from "@/components/participants/groups/GroupPicker";
import ManageGroupsPanel from "@/components/participants/groups/ManageGroupsPanel";
import { formatWeight, peopleCount } from "@/lib/roster/participants";

export function GroupDialogs({
  dialogs,
  picker,
  summaryState,
  management,
  access,
  bulk,
}) {
  const {
    openPanel,
    setOpenPanel,
    groupPicker,
    newGroup,
    setNewGroup,
    bulkConfirm,
    setBulkConfirm,
  } = dialogs;
  const { groupRows, closeGroupPicker } = picker;
  const { total } = summaryState;
  const {
    groupsBusyKey,
    runGroupAction,
    groupBusyKeyFor,
    groupBulk,
    countOnlyGroup,
    deleteGroup,
    renameGroup,
    createGroup,
    selectGroupPeople,
    submitNewGroup,
  } = management;
  const { mutable } = access;
  const { bulkBusy, confirmBulk } = bulk;

  return (
    <>
      {openPanel?.type === "groups" && (
        <ManageGroupsPanel
          groups={groupRows.groups}
          ungrouped={groupRows.ungrouped}
          totals={{ total }}
          busyKey={groupsBusyKey}
          readOnly={!mutable}
          onSetWeight={(entry, weight) =>
            runGroupAction(groupBusyKeyFor("weight", entry), () =>
              groupBulk(
                entry,
                { weight },
                (count) =>
                  `Set weight ${formatWeight(weight)} for ${peopleCount(count)}.`,
              ),
            )
          }
          onSetIncluded={(entry, nextIncluded) =>
            runGroupAction(groupBusyKeyFor("included", entry), () =>
              groupBulk(entry, { included: nextIncluded }, (count) =>
                nextIncluded
                  ? `${peopleCount(count)} now count in the results.`
                  : `Left ${peopleCount(count)} out of the results.`,
              ),
            )
          }
          onCountOnly={(entry) =>
            runGroupAction(groupBusyKeyFor("countOnly", entry), () =>
              countOnlyGroup(entry),
            )
          }
          onDelete={(entry) =>
            runGroupAction(groupBusyKeyFor("delete", entry), () =>
              deleteGroup(entry),
            )
          }
          onRename={(entry, nextName) =>
            runGroupAction(groupBusyKeyFor("rename", entry), () =>
              renameGroup(entry, nextName),
            )
          }
          onCreate={(name) => runGroupAction("create", () => createGroup(name))}
          onSelectPeople={selectGroupPeople}
          onClose={() => setOpenPanel(null)}
        />
      )}

      {groupPicker && (
        <GroupPicker
          title={groupPicker.title}
          groups={groupPicker.groups}
          state={groupPicker.state}
          counts={groupPicker.counts}
          busy={bulkBusy}
          onApply={(result) => closeGroupPicker(result)}
          onClose={() => closeGroupPicker(null)}
          onCreateGroup={createGroup}
        />
      )}

      {newGroup && (
        <Modal
          as="form"
          size="sm"
          title="New group"
          busy={newGroup.busy}
          noValidate
          onClose={() => {
            if (!newGroup.busy) setNewGroup(null);
          }}
          onSubmit={(submitEvent) => void submitNewGroup(submitEvent)}
          footer={
            <>
              <AppButton
                variant="text"
                disabled={newGroup.busy}
                onClick={() => setNewGroup(null)}
              >
                Cancel
              </AppButton>
              <AppButton
                type="submit"
                busy={newGroup.busy}
                disabled={newGroup.busy}
              >
                Create
              </AppButton>
            </>
          }
        >
          <FormField label="Group name" error={newGroup.error || null}>
            <input
              type="text"
              className="form-control"
              maxLength={100}
              value={newGroup.name}
              disabled={newGroup.busy}
              data-autofocus
              onChange={(changeEvent) =>
                setNewGroup((current) => ({
                  ...current,
                  name: changeEvent.target.value,
                  error: "",
                }))
              }
            />
          </FormField>
        </Modal>
      )}

      {bulkConfirm && (
        <ConfirmDialog
          title={`Apply to ${peopleCount(bulkConfirm.count)}?`}
          confirmLabel="Apply"
          onConfirm={() => void confirmBulk()}
          onClose={() => setBulkConfirm(null)}
        >
          <p className="mb-0">
            This changes everyone selected, including people not on this page.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
