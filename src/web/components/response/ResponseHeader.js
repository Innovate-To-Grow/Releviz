import AppButton from "@/components/ui/AppButton";
import PageHeader from "@/components/layout/PageHeader";
import StatusBadge from "@/components/feedback/StatusBadge";
import { RefreshIcon, SuccessIcon } from "@/components/ui/icons";

export function ResponseHeader({
  participantName,
  submitted,
  startsAvailable,
  handleRefresh,
  isRefreshing,
}) {
  return (
    <PageHeader
      headingLevel={2}
      eyebrow="Your availability"
      title={
        <>
          Welcome, {participantName}{" "}
          {submitted ? (
            <StatusBadge
              status="submitted"
              dot={false}
              className="ms-1 align-middle"
            >
              <span className="icon-inline" aria-hidden="true">
                <SuccessIcon />
              </span>
              Submitted
            </StatusBadge>
          ) : (
            <StatusBadge status="draft" className="ms-1 align-middle">
              Draft
            </StatusBadge>
          )}
        </>
      }
      lede={
        startsAvailable
          ? "Every time starts as Available. Paint Busy over the times that do not work for you."
          : "Choose a status, then click or drag across the times below."
      }
      actions={
        <AppButton
          onClick={handleRefresh}
          variant="outlined"
          icon={<RefreshIcon />}
          disabled={isRefreshing}
          busy={isRefreshing}
        >
          {isRefreshing ? "Refreshing…" : "Refresh"}
        </AppButton>
      }
    />
  );
}
