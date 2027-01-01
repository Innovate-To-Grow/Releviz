import AppButton from "@/components/ui/AppButton";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

export function Pagination({ pagination, disabled, onPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div className="pagination-row import-sheet__pagination">
      <div className="d-flex flex-wrap align-items-center gap-2 ms-auto">
        <AppButton
          variant="outlined"
          size="sm"
          icon={<ChevronLeftIcon />}
          disabled={disabled || pagination.page <= 1}
          onClick={() => onPage(pagination.page - 1)}
        >
          Previous
        </AppButton>
        <span className="pagination-row__count">
          Page {pagination.page} of {pagination.pages}
        </span>
        <AppButton
          variant="outlined"
          size="sm"
          icon={<ChevronRightIcon />}
          disabled={disabled || pagination.page >= pagination.pages}
          onClick={() => onPage(pagination.page + 1)}
        >
          Next
        </AppButton>
      </div>
    </div>
  );
}
