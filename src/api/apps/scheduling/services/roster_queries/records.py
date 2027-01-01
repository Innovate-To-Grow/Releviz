"""Roster querysets, filters, and summary payloads."""

from django.db.models import (
    BooleanField,
    Case,
    CharField,
    DateTimeField,
    Exists,
    FloatField,
    OuterRef,
    Subquery,
    Value,
    When,
)
from django.db.models.functions import Coalesce, NullIf

from apps.authn.models import ContactEmail
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import EventInvitation, TemporaryEventSession, Weight

# Where the latest invitation email stands: still to be sent, or given up on.
DELIVERY_QUEUED = "queued"

DELIVERY_FAILED = "failed"


def roster_queryset(event):
    weight_query = Weight.objects.filter(
        event=event,
        participant_id=OuterRef("pk"),
    )
    invitation_query = EventInvitation.objects.filter(
        event=event,
        member_id=OuterRef("member_id"),
    ).order_by("-created_at")
    queryset = (
        event.participants.select_related("member")
        .prefetch_related("groups")
        .annotate(
            roster_weight=Coalesce(
                Subquery(weight_query.values("weight")[:1], output_field=FloatField()),
                Value(1.0),
                output_field=FloatField(),
            ),
            roster_included=Coalesce(
                Subquery(weight_query.values("included")[:1], output_field=BooleanField()),
                Value(True),
                output_field=BooleanField(),
            ),
            roster_invitation_id=Subquery(invitation_query.values("pk")[:1]),
            roster_invitation_email=Subquery(
                invitation_query.values("email")[:1],
                output_field=CharField(),
            ),
            roster_invitation_first_sent=Subquery(
                invitation_query.values("first_sent_at")[:1],
                output_field=DateTimeField(),
            ),
            roster_invitation_accepted=Subquery(
                invitation_query.values("accepted_at")[:1],
                output_field=DateTimeField(),
            ),
            # Whether the person ever opened a temporary link session.
            roster_signed_in=Exists(
                TemporaryEventSession.objects.filter(participant_id=OuterRef("pk"))
            ),
        )
    )
    # Accounts created with an email code keep their address only as a
    # primary contact email (Member.get_primary_email), so that is the last
    # resort for someone without an invitation, such as the organizer's own
    # row.
    primary_contact = ContactEmail.objects.filter(
        member_id=OuterRef("member_id"), email_type="primary"
    ).order_by("created_at")
    # The newest invitation email for the person's latest invitation, reduced
    # to whether it is still to be sent or was given up on; a delivered,
    # uncertain, or canceled one leaves the value null.
    latest_invitation_job = (
        EmailDeliveryJob.objects.filter(
            invitation_id=OuterRef("roster_invitation_id"),
            message_type=EmailMessageLog.MessageType.INVITATION,
        )
        .annotate(
            delivery=Case(
                When(
                    status__in=EmailDeliveryJob.IN_FLIGHT_STATUSES,
                    then=Value(DELIVERY_QUEUED),
                ),
                When(
                    status=EmailDeliveryJob.Status.PERMANENT_FAILURE,
                    then=Value(DELIVERY_FAILED),
                ),
                default=Value(None),
                output_field=CharField(),
            )
        )
        .order_by("-created_at", "-pk")
    )
    return queryset.annotate(
        roster_email=Coalesce(
            NullIf("contact_email", Value("")),
            "roster_invitation_email",
            NullIf("member__email", Value("")),
            Subquery(primary_contact.values("email_address")[:1], output_field=CharField()),
            Value(""),
            output_field=CharField(),
        ),
        roster_invitation_status=Case(
            When(roster_invitation_first_sent__isnull=True, then=Value("not_sent")),
            When(roster_invitation_accepted__isnull=False, then=Value("accepted")),
            default=Value("sent"),
            output_field=CharField(),
        ),
        roster_invitation_delivery=Subquery(
            latest_invitation_job.values("delivery")[:1],
            output_field=CharField(),
        ),
    )
