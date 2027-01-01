from django.db import transaction

from apps.mail.models import EmailDeliveryRequest
from apps.scheduling.models import Event
from apps.scheduling.services.invitation_delivery.invitations import upsert_and_send_invitations
from apps.scheduling.services.invitation_delivery.jobs import _request_result
from apps.scheduling.services.invitations.addresses import normalize_phone
from apps.scheduling.services.invitations.errors import EventEmailRequestError
from apps.scheduling.services.messages.fingerprints import payload_fingerprint
from apps.scheduling.services.roster.managed import create_or_reuse_managed_participant


@transaction.atomic
def create_or_reuse_managed_participant_and_send(
    *,
    event: Event,
    organizer,
    name: str,
    email: str,
    idempotency_key,
    phone: str = "",
    organizer_managed: bool = False,
) -> dict:
    """Create/restore one roster person and atomically queue their invitation.

    A participant that is already visible is a no-op for a new idempotency key.
    Replaying the original key still returns the original delivery request.
    An organizer-managed person never receives email, so their request only
    records the key.
    """

    # Serialize on the event so a double-submitted key sees the receipt its
    # twin wrote instead of colliding on one_email_delivery_request_per_key.
    event = Event.objects.select_for_update().get(pk=event.pk)
    normalized_name = str(name or "").strip()
    normalized_email = str(email or "").strip().lower()
    normalized_phone = normalize_phone(phone)
    managed_fingerprint = payload_fingerprint(
        {
            "operation": "managed_participant",
            "name": normalized_name,
            "email": normalized_email,
            "phone": normalized_phone,
            "organizerManaged": organizer_managed,
        }
    )
    previous = EmailDeliveryRequest.objects.filter(
        event=event,
        operation=EmailDeliveryRequest.Operation.INVITATION,
        idempotency_key=idempotency_key,
    ).first()
    if previous is not None and previous.request_fingerprint != managed_fingerprint:
        raise EventEmailRequestError(
            "This idempotency key was already used with different participant details.",
            status_code=409,
        )

    result = create_or_reuse_managed_participant(
        event=event,
        organizer=organizer,
        name=normalized_name,
        email=normalized_email,
        phone=normalized_phone,
        organizer_managed=organizer_managed,
    )
    previous_exists = previous is not None
    # Organizer-managed people never receive email; their receipt only records the key.
    should_send = not organizer_managed and (
        result["participantCreated"] or result["participantRestored"] or previous_exists
    )
    delivery_result = None
    if should_send:
        delivery_result = upsert_and_send_invitations(
            event=event,
            emails=[normalized_email],
            invited_by=organizer,
            idempotency_key=idempotency_key,
            request_fingerprint=managed_fingerprint,
        )
    elif previous_exists:
        delivery_result = _request_result(previous, event=event, idempotent=True, hydrate=True)
    else:
        request_record = EmailDeliveryRequest.objects.create(
            event=event,
            requested_by=organizer,
            operation=EmailDeliveryRequest.Operation.INVITATION,
            idempotency_key=idempotency_key,
            request_fingerprint=managed_fingerprint,
            recipient_count=0,
            created_job_count=0,
        )
        delivery_result = _request_result(
            request_record,
            event=event,
            idempotent=False,
            hydrate=True,
        )
    result["deliveryResult"] = delivery_result
    return result
