import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export function useRosterQuery({ access }) {
  const { resetEdits } = access;

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [invitationStatus, setInvitationStatus] = useState("");
  const [included, setIncluded] = useState("");
  // Explicit ids survive paging; select-all mode means everyone matching
  // the filter, however many pages that is.
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [selectAllMode, setSelectAllMode] = useState(false);

  const searchRef = useRef("");

  const sectionRef = useRef(null);
  const headingRef = useRef(null);

  const filters = useMemo(
    () => ({ search, group, submitted, invitationStatus, included }),
    [group, included, invitationStatus, search, submitted],
  );

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setSelectAllMode(false);
  }, []);

  // Filter changes start from page one and drop a selection of "everyone
  // matching", since that no longer means the same people.
  const applyFilters = useCallback((patch) => {
    if (Object.hasOwn(patch, "group")) setGroup(patch.group);
    if (Object.hasOwn(patch, "submitted")) setSubmitted(patch.submitted);
    if (Object.hasOwn(patch, "invitationStatus"))
      setInvitationStatus(patch.invitationStatus);
    if (Object.hasOwn(patch, "included")) setIncluded(patch.included);
    setPage(1);
    setSelectAllMode(false);
  }, []);

  const clearSearch = useCallback(() => {
    searchRef.current = "";
    setSearchInput("");
    setSearch("");
  }, []);

  const clearFilters = useCallback(() => {
    clearSearch();
    applyFilters({
      group: "",
      submitted: "",
      invitationStatus: "",
      included: "",
    });
  }, [applyFilters, clearSearch]);

  const showFailedInvitations = useCallback(() => {
    clearSearch();
    applyFilters({
      group: "",
      submitted: "",
      invitationStatus: "failed",
      included: "",
    });
    sectionRef.current?.scrollIntoView?.({ block: "start" });
    headingRef.current?.focus?.({ preventScroll: true });
  }, [applyFilters, clearSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      if (next === searchRef.current) return;
      searchRef.current = next;
      setSearch(next);
      setPage(1);
      setSelectAllMode(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const removeChip = (key) => {
    if (key === "search") clearSearch();
    else if (key === "response")
      applyFilters({ submitted: "", invitationStatus: "" });
    else applyFilters({ [key]: "" });
  };

  if (resetEdits) clearSelection();

  return {
    page,
    setPage,
    pageSize,
    setPageSize,
    searchInput,
    setSearchInput,
    group,
    setGroup,
    submitted,
    invitationStatus,
    included,
    selectedIds,
    setSelectedIds,
    selectAllMode,
    setSelectAllMode,
    filters,
    clearSelection,
    applyFilters,
    clearFilters,
    showFailedInvitations,
    removeChip,
    sectionRef,
    headingRef,
  };
}
