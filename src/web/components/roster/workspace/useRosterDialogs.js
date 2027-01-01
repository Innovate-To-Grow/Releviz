import { useState } from "react";

export function useRosterDialogs({ access }) {
  const { resetEdits } = access;

  // One side panel at a time: null | { type: "person", id, participant }
  // | { type: "add" } | { type: "groups" } | { type: "import" }.
  const [openPanel, setOpenPanel] = useState(null);
  // Rows whose last change hit a newer version, shaped
  // { [participantId]: { message, updates } }; the row shows the latest
  // values with Apply again / Dismiss.
  const [rowConflicts, setRowConflicts] = useState({});

  // { selector, preview, resend, resendPreview, busy, error,
  // clearSelection, onSettled } while open.
  const [sendDialog, setSendDialog] = useState(null);
  // { preview, busy, error } while open: `preview` is the reminders
  // preview reply, with its counts, `email` and `sample`.
  const [reminderDialog, setReminderDialog] = useState(null);

  // { title, groups, state, counts, resolve?, onApply? } while open.
  const [groupPicker, setGroupPicker] = useState(null);
  const [newGroup, setNewGroup] = useState(null);
  const [bulkConfirm, setBulkConfirm] = useState(null);

  const [removeTarget, setRemoveTarget] = useState(null);

  // Leaving the active state closes everything that could change the list.

  if (resetEdits) {
    setOpenPanel(null);
    setSendDialog(null);
    setReminderDialog(null);
    setGroupPicker(null);
    setNewGroup(null);
    setBulkConfirm(null);
    setRemoveTarget(null);

    setRowConflicts({});
  }

  return {
    openPanel,
    setOpenPanel,
    rowConflicts,
    setRowConflicts,
    sendDialog,
    setSendDialog,
    reminderDialog,
    setReminderDialog,
    groupPicker,
    setGroupPicker,
    newGroup,
    setNewGroup,
    bulkConfirm,
    setBulkConfirm,
    removeTarget,
    setRemoveTarget,
  };
}
