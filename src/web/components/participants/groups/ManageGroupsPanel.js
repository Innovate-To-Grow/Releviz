"use client";

import { useState } from "react";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Drawer from "@/components/participants/controls/Drawer";
import { groupNameError } from "@/lib/roster/participants";
import {
  NewGroupForm,
  useGroupCreation,
} from "@/components/participants/groups/NewGroupForm";
import { useGroupRename } from "@/components/participants/groupTable/GroupName";
import { useGroupWeights } from "@/components/participants/groupTable/GroupWeight";
import { GroupTable } from "@/components/participants/groupTable/GroupTable";

/**
 * Side drawer listing every group with its head count, shared weight and
 * how many of its people count in the results, plus rename, count-only,
 * delete and create. The `No group` bucket has the same controls but no
 * menu. `busyKey` names the request in flight (`create`, `rename:{id}`,
 * `weight:{id}`, `included:{id}`, `countOnly:{id}`, `delete:{id}`, with
 * `ungrouped` standing in for the bucket's id).
 */
export default function ManageGroupsPanel({
  groups = [],
  ungrouped = { count: 0, weight: null, includedCount: 0 },
  totals = null,
  busyKey = "",
  error = "",
  readOnly = false,
  onSetWeight,
  onSetIncluded,
  onCountOnly,
  onDelete,
  onRename,
  onCreate,
  onSelectPeople,
  onClose,
}) {
  const creation = useGroupCreation();
  const { newName, setCreateError, cancelCreate } = creation;
  const [confirm, setConfirm] = useState(null);
  const [localError, setLocalError] = useState("");

  const busy = Boolean(busyKey);
  const locked = readOnly || busy;

  const totalPeople =
    totals?.total ??
    groups.reduce((sum, group) => sum + (group.count || 0), 0) +
      (ungrouped.count || 0);

  const run = async (action) => {
    setLocalError("");
    try {
      return await action();
    } catch (caught) {
      setLocalError(caught?.message || "That change could not be saved.");
      return false;
    }
  };

  const rename = useGroupRename({ run, onRename });
  const weights = useGroupWeights({ run, onSetWeight });

  const submitCreate = async (submitEvent) => {
    submitEvent.preventDefault();
    const message = groupNameError(newName);
    if (message) {
      setCreateError(message);
      return;
    }
    const created = await run(() => onCreate(newName.trim()));
    if (created !== false) cancelCreate();
  };

  const confirmAction = async () => {
    const { type, group } = confirm;
    await run(() => (type === "delete" ? onDelete(group) : onCountOnly(group)));
    setConfirm(null);
  };

  return (
    <>
      <Drawer
        size="wide"
        title="Groups"
        subtitle="Groups are labels for filtering and changing many people at once. Results use each person's weight and whether they count."
        onClose={onClose}
        busy={busy}
        dialogOpen={Boolean(confirm)}
        closeLabel="Close groups"
        className="participants-groups-panel"
        footer={
          <AppButton variant="outlined" onClick={onClose} disabled={busy}>
            Close
          </AppButton>
        }
      >
        {(error || localError) && (
          <Alert variant="danger" role="alert">
            {error || localError}
          </Alert>
        )}
        {groups.length === 0 ? (
          <p className="text-secondary mb-0">
            No groups yet. Groups let you filter the list and set weight or
            counting for several people at once.
          </p>
        ) : (
          <GroupTable
            ungrouped={ungrouped}
            groups={groups}
            busy={busy}
            busyKey={busyKey}
            rename={rename}
            locked={locked}
            weights={weights}
            run={run}
            onSetIncluded={onSetIncluded}
            onSelectPeople={onSelectPeople}
            setConfirm={setConfirm}
          />
        )}
        <NewGroupForm
          submitCreate={submitCreate}
          creation={creation}
          busy={busy}
          createBusy={busyKey === "create"}
          locked={locked}
          readOnly={readOnly}
        />
      </Drawer>
      {confirm?.type === "countOnly" && (
        <ConfirmDialog
          title={`Count only ${confirm.group.name} in the results?`}
          confirmLabel="Count only this group"
          busy={busyKey === `countOnly:${confirm.group.id}`}
          onConfirm={() => void confirmAction()}
          onClose={() => setConfirm(null)}
        >
          <p className="mb-0">
            {Math.max(totalPeople - (confirm.group.count || 0), 0)} people
            outside {confirm.group.name} will be left out. Weights don&apos;t
            change.
          </p>
        </ConfirmDialog>
      )}
      {confirm?.type === "delete" && (
        <ConfirmDialog
          title={`Delete group ${confirm.group.name}?`}
          confirmLabel="Delete group"
          busy={busyKey === `delete:${confirm.group.id}`}
          onConfirm={() => void confirmAction()}
          onClose={() => setConfirm(null)}
        >
          <p className="mb-0">People stay on the participant list.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
