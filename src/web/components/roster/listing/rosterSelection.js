import { activeRosterFilter } from "@/lib/roster/participants";

export function rosterSelection({ query, listing }) {
  const {
    setSelectedIds,
    setSelectAllMode,
    selectAllMode,
    selectedIds,
    filters,
  } = query;
  const { participants, pagination } = listing;

  const toggleSelect = (participantId, checked) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(participantId);
      else next.delete(participantId);
      return next;
    });
    if (!checked) setSelectAllMode(false);
  };

  const togglePage = (checked) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      participants.forEach((participant) => {
        if (checked) next.add(participant.id);
        else next.delete(participant.id);
      });
      return next;
    });
    if (!checked) setSelectAllMode(false);
  };

  const selectedCount = selectAllMode
    ? Number(pagination.total || 0)
    : selectedIds.size;
  const notOnPage = [...selectedIds].filter(
    (participantId) =>
      !participants.some((participant) => participant.id === participantId),
  ).length;

  const selectionSelector = () =>
    selectAllMode
      ? { filter: activeRosterFilter(filters) }
      : { participantIds: [...selectedIds] };

  return {
    toggleSelect,
    togglePage,
    selectedCount,
    notOnPage,
    selectionSelector,
  };
}
