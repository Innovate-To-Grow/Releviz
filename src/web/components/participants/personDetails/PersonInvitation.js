import AppButton from "@/components/ui/AppButton";
import StatusBadge from "@/components/feedback/StatusBadge";
import { SendIcon } from "@/components/ui/icons";
import { formatDateTimeInTimezone } from "@/lib/shared/format";
import { invitationBadge } from "@/lib/roster/participants";

export function PersonInvitation({ p, ids, locked, onSendInvitation }) {
  const invitation = invitationBadge(p);

  const sentOn = p.invitationSentAt
    ? `Sent on ${formatDateTimeInTimezone(p.invitationSentAt)}`
    : invitation.label;

  return (
    <section
      className="participants-person__section"
      aria-labelledby={`${ids}-invitation`}
    >
      <h3 id={`${ids}-invitation`} className="h6">
        Invitation
      </h3>
      <div className="d-flex flex-wrap align-items-center gap-2">
        <StatusBadge status={invitation.status}>
          {p.invitationStatus === "sent" && !p.invitationDelivery
            ? sentOn
            : invitation.label}
        </StatusBadge>
        <AppButton
          size="sm"
          variant="outlined"
          icon={<SendIcon />}
          disabled={locked || p.invitationDelivery === "queued"}
          onClick={() => onSendInvitation?.(p)}
        >
          {p.invitationStatus === "not_sent" ? "Send invitation" : "Resend"}
        </AppButton>
      </div>
    </section>
  );
}
