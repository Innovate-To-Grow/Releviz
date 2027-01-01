import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

export function PersonNavigation({ busy, position, guard }) {
  return (
    <div className="participants-person__nav">
      <button
        type="button"
        className="btn btn-link btn-sm p-0 participants-person__nav-button"
        aria-label="Previous person"
        disabled={busy || position.index <= 0}
        onClick={() => guard("prev")}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </button>
      <span className="participants-person__position">
        {position.index + 1} of {position.total}
      </span>
      <button
        type="button"
        className="btn btn-link btn-sm p-0 participants-person__nav-button"
        aria-label="Next person"
        disabled={busy || position.index >= position.total - 1}
        onClick={() => guard("next")}
      >
        <ChevronRightIcon aria-hidden="true" />
      </button>
    </div>
  );
}
