import AppButton from "@/components/ui/AppButton";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

export function RosterPagination({ summaryState, query, listing }) {
  const { showPagination, pageSizeId } = summaryState;
  const { pageSize, setPageSize, setPage, page } = query;
  const { loading, pagination } = listing;

  return (
    <>
      {" "}
      {showPagination && (
        <div className="pagination-row participants-pagination">
          <div className="d-flex align-items-center gap-2">
            <label className="pagination-row__count mb-0" htmlFor={pageSizeId}>
              Rows per page
            </label>
            <select
              id={pageSizeId}
              className="form-select form-select-sm w-auto"
              aria-label="Rows per page"
              value={pageSize}
              onChange={(changeEvent) => {
                setPageSize(Number(changeEvent.target.value));
                setPage(1);
              }}
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <AppButton
              variant="outlined"
              size="sm"
              icon={<ChevronLeftIcon />}
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </AppButton>
            <span className="pagination-row__count">
              Page {pagination.page || page} of {pagination.pages || 1}
            </span>
            <AppButton
              variant="outlined"
              size="sm"
              icon={<ChevronRightIcon />}
              disabled={page >= (pagination.pages || 1) || loading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </AppButton>
          </div>
        </div>
      )}
    </>
  );
}
