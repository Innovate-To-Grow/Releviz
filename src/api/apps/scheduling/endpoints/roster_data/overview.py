from django.db.models import Count, Q

from apps.scheduling.endpoints.roster_data.summary import roster_totals
from apps.scheduling.payloads.delivery import delivery_request_status_payload
from apps.scheduling.services.invitations.reminders import reminder_candidates
from apps.scheduling.services.roster_queries.records import DELIVERY_FAILED, DELIVERY_QUEUED


def not_invited_query(event) -> Q:
    """Rows a plain send (no resend) would queue an invitation for right now."""

    return (
        Q(roster_invitation_status="not_sent", organizer_managed=False)
        & ~Q(member_id=event.organizer_id)
        & ~Q(roster_email="")
        & (
            Q(roster_invitation_delivery__isnull=True)
            | Q(roster_invitation_delivery=DELIVERY_FAILED)
        )
    )


def roster_overall(event, queryset) -> dict:
    """Whole-roster counts for the header summary and the email menu.

    ``queryset`` is the unfiltered roster. ``remindable`` counts the
    invitations a reminder run would consider whether or not reminders are
    enabled; those are invitation rows, so ``total`` does not bound them.
    """

    totals = roster_totals(
        queryset,
        notInvited=Count("pk", filter=not_invited_query(event)),
        sending=Count("pk", filter=Q(roster_invitation_delivery=DELIVERY_QUEUED)),
        failed=Count("pk", filter=Q(roster_invitation_delivery=DELIVERY_FAILED)),
        noEmail=Count("pk", filter=Q(organizer_managed=True)),
    )
    return {
        "total": totals["total"],
        "submitted": totals["submitted"],
        "notSubmitted": totals["notSubmitted"],
        "included": totals["included"],
        "excluded": totals["excluded"],
        "notInvited": totals["notInvited"],
        "sending": totals["sending"],
        "failed": totals["failed"],
        "noEmail": totals["noEmail"],
        "remindable": reminder_candidates(event).count(),
    }


def latest_delivery_request(event) -> dict | None:
    # Managed-participant idempotency records may intentionally contain zero
    # recipients when the person is already visible in the roster.  Those
    # receipts must not hide the most recent real delivery (including a failed
    # delivery that still needs an organizer retry).
    request_record = (
        event.email_delivery_requests.filter(recipient_count__gt=0).order_by("-created_at").first()
    )
    if request_record is None:
        return None
    return delivery_request_status_payload(request_record)
