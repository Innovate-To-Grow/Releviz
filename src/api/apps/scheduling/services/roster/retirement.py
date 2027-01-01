from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import Event, EventInvitation
from apps.scheduling.services.roster.errors import RosterImportError

EMAIL_SENDING_MESSAGE = "An email to this person is being sent right now. Try again in a minute."


def _retire_invitations(invitations, now) -> None:
    """Cancel the queued emails of invitations that are about to be deleted.

    A delivery that is already being handed to the provider cannot be pulled
    back, so the change waits for it instead of losing track of it.
    """

    invitation_ids = [invitation.pk for invitation in invitations]
    if not invitation_ids:
        return
    jobs = list(
        EmailDeliveryJob.objects.select_for_update()
        .filter(invitation_id__in=invitation_ids)
        .order_by("pk")
    )
    if any(job.status == EmailDeliveryJob.Status.PROCESSING for job in jobs):
        raise RosterImportError(EMAIL_SENDING_MESSAGE, status_code=409)
    EmailDeliveryJob.objects.filter(
        pk__in=[job.pk for job in jobs],
        status__in=[EmailDeliveryJob.Status.PENDING, EmailDeliveryJob.Status.RETRY],
    ).update(
        status=EmailDeliveryJob.Status.CANCELED,
        last_error="The person was changed on the event's participant list.",
        locked_at=None,
        lock_token=None,
        updated_at=now,
    )


def _member_invitations(event: Event, member_id) -> list:
    return list(
        EventInvitation.objects.select_for_update()
        .filter(event=event, member_id=member_id)
        .order_by("pk")
    )
