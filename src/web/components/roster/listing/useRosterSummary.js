import { useId } from "react";
import { countsLine, filterChips } from "@/lib/roster/participants";

export function useRosterSummary({ listing, query, picker }) {
  const { overall, stats, loaded, loading, pagination } = listing;
  const { filters } = query;
  const { namedGroups } = picker;

  const controlIds = useId();

  const total = Number(overall?.total ?? stats.total ?? 0);
  const chips = filterChips(filters);
  const hasActiveFilters = chips.length > 0;
  const trulyEmpty = loaded && !hasActiveFilters && total === 0;
  const showToolbar = loaded && !trulyEmpty;
  const showPagination =
    loaded && !loading && Number(pagination.total || 0) > 25;

  const summary = countsLine({
    total,
    shown: Number(pagination.total || 0),
    submitted: Number(overall?.submitted ?? stats.submitted ?? 0),
    notSubmitted: Number(overall?.notSubmitted ?? stats.notSubmitted ?? 0),
    groups: namedGroups.length,
    filtering: hasActiveFilters,
  });
  const excludedCount = Number(overall?.excluded ?? stats.excluded ?? 0);

  const pageSizeId = `${controlIds}-page-size`;

  return {
    total,
    chips,
    trulyEmpty,
    showToolbar,
    showPagination,
    excludedCount,
    pageSizeId,
    summary,
  };
}
