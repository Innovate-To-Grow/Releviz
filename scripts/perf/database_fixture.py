"""Create the organizer, weighted roster and group memberships of a scale event."""

from __future__ import annotations

from datetime import timedelta

from scripts.perf.scale_data import PARTICIPANT_TOTAL, SLOT_TOTAL, event_dates, participant_weight


def member_for_email(email: str, *, first_name: str, last_name: str):
    from django.contrib.auth import get_user_model

    from apps.authn.models import ContactEmail

    Member = get_user_model()
    contact = ContactEmail.objects.select_related("member").filter(email_address=email).first()
    if contact is not None:
        member = contact.member
        if member is None:
            raise RuntimeError(f"contact {email} has no member")
        changed = []
        if member.access_level != Member.AccessLevel.FULL:
            member.access_level = Member.AccessLevel.FULL
            changed.append("access_level")
        if not member.is_active:
            member.is_active = True
            changed.append("is_active")
        if changed:
            member.save(update_fields=changed)
        if not contact.verified:
            contact.verified = True
            contact.save(update_fields=["verified", "updated_at"])
        return member

    member = Member.objects.create_user(
        email=email,
        first_name=first_name,
        last_name=last_name,
        access_level=Member.AccessLevel.FULL,
        is_active=True,
    )
    ContactEmail.objects.create(
        member=member,
        email_address=email,
        email_type="primary",
        verified=True,
    )
    return member


def create_event(args):
    from django.utils import timezone

    from apps.scheduling.models import Event, UserEvent

    now = timezone.now()
    specific_dates = event_dates(now.date() + timedelta(days=1))
    existing = Event.objects.select_for_update().filter(code=args.event_code).first()
    if existing is not None:
        if not args.replace:
            raise RuntimeError(
                f"event {args.event_code} already exists; rerun with --replace to delete only "
                "that exact event"
            )
        existing.delete()

    organizer_email = f"scale-organizer+{args.event_code.lower()}@releviz.local"
    organizer = member_for_email(
        organizer_email,
        first_name="Scale",
        last_name="Organizer",
    )
    event = Event.objects.create(
        code=args.event_code,
        name="Releviz 1000-person performance fixture",
        start_minutes=9 * 60,
        end_minutes=19 * 60,
        slot_minutes=15,
        spans_next_day=False,
        days=[],
        mode="mixed",
        organizer=organizer,
        participant_view_permission="realtime",
        day_selection_type="specific_dates",
        specific_dates=specific_dates,
        timezone="UTC",
        access_mode="invite_only",
        meeting_duration_minutes=60,
        status=Event.Status.ACTIVE,
        opened_at=now,
    )
    UserEvent.objects.get_or_create(member=organizer, event=event, role="organizer")
    return event, organizer


def _assign_groups(event, participants):
    from apps.scheduling.models import Participant, ParticipantGroup

    groups = ParticipantGroup.objects.bulk_create(
        [ParticipantGroup(event=event, name=f"Group {number:02d}") for number in range(1, 21)]
    )
    membership = Participant.groups.through
    membership.objects.bulk_create(
        [
            membership(participant=participant, participantgroup=groups[index % len(groups)])
            for index, participant in enumerate(participants)
        ],
        batch_size=250,
    )


def create_roster(event):
    from apps.scheduling.models import EventResultSnapshot, Participant, UserEvent, Weight

    members = []
    for participant_index in range(PARTICIPANT_TOTAL):
        ordinal = participant_index + 1
        members.append(
            member_for_email(
                f"scale-{ordinal:04d}+{event.code.lower()}@releviz.local",
                first_name="Scale",
                last_name=f"Participant {ordinal:04d}",
            )
        )

    participants = Participant.objects.bulk_create(
        [
            Participant(
                event=event,
                member=member,
                participant_name=f"Scale Participant {index + 1:04d}",
                availability_inperson=[0.0] * SLOT_TOTAL,
                availability_virtual=[0.0] * SLOT_TOTAL,
                sort_order=index,
            )
            for index, member in enumerate(members)
        ],
        batch_size=25,
    )
    _assign_groups(event, participants)
    Weight.objects.bulk_create(
        [
            Weight(
                event=event,
                participant=participant,
                weight=participant_weight(index),
                included=True,
            )
            for index, participant in enumerate(participants)
        ],
        batch_size=250,
    )
    UserEvent.objects.bulk_create(
        [UserEvent(member=member, event=event, role="participant") for member in members],
        batch_size=250,
    )
    EventResultSnapshot.objects.create(
        event=event,
        requested_revision=event.results_revision,
        status=EventResultSnapshot.Status.REFRESHING,
    )
    return members, participants
