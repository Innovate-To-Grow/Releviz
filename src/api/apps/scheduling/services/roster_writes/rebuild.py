from django.db.models import Q

from apps.authn.models import EmailAuthChallenge
from apps.mail.models import EmailDeliveryJob, EmailMessageLog
from apps.scheduling.models import Event, EventInvitation, Participant, TemporaryEventSession
from apps.scheduling.services.roster.errors import RosterImportError
from apps.scheduling.services.roster.managed_members import delete_organizer_managed_members


def _rebuild_event_roster(event: Event, now) -> None:
    # Keep the destructive path in the same lock order as account upgrades:
    # member/contact (resolved by the caller), participant, challenge/job,
    # session, then invitation. Schedule writes that already own one
    # participant can finish without forming Participant <-> Invitation cycles.
    participants = list(event.participants.select_for_update().order_by("pk"))
    participant_member_ids = [participant.member_id for participant in participants]
    challenges = list(
        EmailAuthChallenge.objects.select_for_update()
        .filter(
            purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS,
            member_id__in=participant_member_ids,
        )
        .order_by("pk")
    )
    challenge_ids = [challenge.pk for challenge in challenges]
    jobs = list(
        EmailDeliveryJob.objects.select_for_update()
        .filter(Q(event=event) | Q(auth_challenge_id__in=challenge_ids))
        .order_by("pk")
    )
    if any(job.status == EmailDeliveryJob.Status.PROCESSING for job in jobs):
        raise RosterImportError(
            "Wait for in-progress email deliveries to finish before rebuilding the participant list.",
            status_code=409,
        )
    if challenge_ids:
        EmailAuthChallenge.objects.filter(
            pk__in=challenge_ids,
            status=EmailAuthChallenge.Status.PENDING,
        ).update(status=EmailAuthChallenge.Status.EXPIRED, updated_at=now)
        EmailDeliveryJob.objects.filter(
            auth_challenge_id__in=challenge_ids,
            status__in=[
                EmailDeliveryJob.Status.PENDING,
                EmailDeliveryJob.Status.RETRY,
            ],
        ).update(
            status=EmailDeliveryJob.Status.CANCELED,
            last_error="The participant list was rebuilt.",
            locked_at=None,
            lock_token=None,
            updated_at=now,
        )
    sessions = list(
        TemporaryEventSession.objects.select_for_update()
        .filter(participant__event=event, revoked_at__isnull=True)
        .order_by("pk")
    )
    if sessions:
        TemporaryEventSession.objects.filter(pk__in=[session.pk for session in sessions]).update(
            revoked_at=now,
            updated_at=now,
        )
    EmailDeliveryJob.objects.filter(
        event=event,
        status__in=[
            EmailDeliveryJob.Status.PENDING,
            EmailDeliveryJob.Status.RETRY,
        ],
    ).exclude(message_type=EmailMessageLog.MessageType.FINAL_CANCELLATION).update(
        status=EmailDeliveryJob.Status.CANCELED,
        locked_at=None,
        lock_token=None,
        updated_at=now,
    )
    event.user_events.filter(role="participant").delete()
    event.roster_bulk_update_receipts.all().delete()
    event.email_delivery_requests.exclude(
        operation="final_cancellation",
    ).delete()
    invitations = list(event.invitations.select_for_update().order_by("pk"))
    if invitations:
        EventInvitation.objects.filter(
            pk__in=[invitation.pk for invitation in invitations]
        ).delete()
    if participants:
        Participant.objects.filter(pk__in=[participant.pk for participant in participants]).delete()
    delete_organizer_managed_members(
        [participant.member_id for participant in participants if participant.organizer_managed]
    )
    event.participant_groups.all().delete()
    event.version += 1
