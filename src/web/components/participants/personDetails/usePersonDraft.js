import { useState } from "react";
import {
  emailError,
  formatWeight,
  nameEditable,
  nameError,
  phoneError,
  weightError,
} from "@/lib/roster/participants";
import {
  draftFrom,
  changesBetween,
} from "@/components/participants/personDetails/changes";

export function usePersonDraft({
  p,
  busy,
  readOnly,
  deadlinePassed,
  onPrev,
  onNext,
  onEditSchedule,
  onClose,
  onSave,
  onOpenGroupPicker,
}) {
  const [initial, setInitial] = useState(() => draftFrom(p));
  const [draft, setDraft] = useState(() => draftFrom(p));
  const [errors, setErrors] = useState({});
  const [localError, setLocalError] = useState("");
  const [pending, setPending] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const canRename = nameEditable(p);
  const canChangeEmail = Boolean(p.canOrganizerEditEmail);
  const managed = Boolean(p.organizerManaged);
  const locked = busy || readOnly || deadlinePassed;
  const changes = changesBetween(initial, draft, { canRename, canChangeEmail });
  const dirty = Object.keys(changes).length > 0;

  const answersThemselves = !p.canOrganizerEditAvailability && !p.isOrganizer;
  const title = p.isOrganizer ? `${p.name} (you)` : p.name;

  const update = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };

  // Every way out of the panel that would lose the draft. The schedule
  // drawer replaces this panel, so it counts as leaving too.
  const leave = {
    prev: () => onPrev?.(),
    next: () => onNext?.(),
    schedule: () => onEditSchedule?.(p),
    close: () => onClose?.(),
  };

  const guard = (action) => {
    if (dirty) setPending(action);
    else leave[action]();
  };

  const confirmPending = () => {
    const action = pending;
    setPending(null);
    setDraft(initial);
    leave[action]();
  };

  const save = async (submitEvent) => {
    submitEvent.preventDefault();
    if (locked || !dirty) return;
    const nextErrors = {
      name: canRename ? nameError(draft.name) : "",
      email: canChangeEmail
        ? emailError(draft.email, { required: !managed })
        : "",
      phone: phoneError(draft.phone),
      weight: weightError(draft.weight),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    setLocalError("");
    try {
      await onSave(changes);
      const saved = {
        ...draft,
        name: draft.name.trim(),
        email: draft.email.trim().toLowerCase(),
        phone: draft.phone.trim(),
        weight: formatWeight(draft.weight),
      };
      setInitial(saved);
      setDraft(saved);
    } catch (caught) {
      setLocalError(caught?.message || "The changes could not be saved.");
    }
  };

  const openGroupPicker = async () => {
    setPickerOpen(true);
    try {
      const result = await onOpenGroupPicker({
        allGroups: draft.allGroups ? "all" : "none",
        byGroup: Object.fromEntries(draft.groupIds.map((id) => [id, "all"])),
      });
      if (!result) return;
      setDraft((current) => {
        const remove = new Set(result.removeGroupIds ?? []);
        const groupIds = current.groupIds.filter((id) => !remove.has(id));
        (result.addGroupIds ?? []).forEach((id) => {
          if (!groupIds.includes(id)) groupIds.push(id);
        });
        return {
          ...current,
          groupIds,
          allGroups:
            typeof result.allGroups === "boolean"
              ? result.allGroups
              : current.allGroups,
        };
      });
    } finally {
      setPickerOpen(false);
    }
  };

  return {
    draft,
    errors,
    localError,
    pending,
    setPending,
    pickerOpen,
    canRename,
    canChangeEmail,
    managed,
    locked,
    dirty,
    answersThemselves,
    title,
    update,
    guard,
    confirmPending,
    save,
    openGroupPicker,
  };
}
