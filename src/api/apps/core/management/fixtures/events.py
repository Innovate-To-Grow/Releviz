from django.utils import timezone

from apps.scheduling.models import Event, Participant, ParticipantGroup, UserEvent, Weight

DEFAULT_EVENT_CODE = "E2EADMIN"
DEFAULT_EVENT_NAME = "E2E Design Review"
DEFAULT_GROUP_NAME = "Design Review"


class SampleEventMixin:
    def _reset_sample_event(self, organizer):
        # The reserved event may have been edited, finalized, or seeded with
        # different identities during a previous browser run. Recreating it
        # gives every E2E run the same complete relation graph; cascading
        # deletes remove stale participants, memberships, results, and meetings.
        Event.objects.filter(code=DEFAULT_EVENT_CODE).delete()
        event = Event.objects.create(
            code=DEFAULT_EVENT_CODE,
            name=DEFAULT_EVENT_NAME,
            organizer=organizer,
            start_minutes=9 * 60,
            end_minutes=17 * 60,
            slot_minutes=30,
            days=[1, 2, 3, 4, 5],
            mode="mixed",
            location="Design Studio",
            participant_view_permission="realtime",
            day_selection_type="days_of_week",
            specific_dates=None,
            timezone="UTC",
            reminders_enabled=False,
            access_mode="open_link",
            meeting_duration_minutes=60,
            status=Event.Status.ACTIVE,
        )
        UserEvent.objects.update_or_create(
            member=organizer,
            event=event,
            role="organizer",
        )
        return event

    def _upsert_sample_participant(self, event, member):
        availability = [1 if index % 3 else 0 for index in range(80)]
        participant, _ = Participant.objects.update_or_create(
            event=event,
            member=member,
            defaults={
                "participant_name": "Nonstaff E2E",
                "availability_inperson": availability,
                "availability_virtual": list(reversed(availability)),
                "submitted": True,
                "sort_order": 1,
                # The seeded full account answered for itself, so it stays Self-managed.
                "response_claimed_at": timezone.now(),
            },
        )
        # Group names are unique per event case-insensitively, so look the
        # group up the same way before creating it; ``add`` is idempotent.
        group = event.participant_groups.filter(name__iexact=DEFAULT_GROUP_NAME).first()
        if group is None:
            group = ParticipantGroup.objects.create(event=event, name=DEFAULT_GROUP_NAME)
        participant.groups.add(group)
        UserEvent.objects.update_or_create(
            member=member,
            event=event,
            role="participant",
        )
        Weight.objects.update_or_create(
            event=event,
            participant=participant,
            defaults={"weight": 0.75, "included": True},
        )
        return participant
