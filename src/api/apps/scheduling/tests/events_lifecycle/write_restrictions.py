from datetime import timedelta

from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant, Weight


def assert_write_restrictions(case, base_url, current_version, schedule_zero, schedule_one):
    case.authenticate(case.other)
    unrelated_metadata = case.client.put(
        base_url,
        {"groupName": "Denied"},
        format="json",
    )
    case.assertEqual(unrelated_metadata.status_code, 403)

    case.authenticate(case.organizer)
    organizer_edit = case.client.put(
        base_url,
        {
            "availabilityInperson": schedule_zero,
            "expectedVersion": current_version,
        },
        format="json",
    )
    case.assertEqual(organizer_edit.status_code, 403)
    invalid_sort = case.client.put(
        base_url,
        {"sortOrder": "bad"},
        format="json",
    )
    case.assertEqual(invalid_sort.status_code, 400)

    case.authenticate(case.participant)
    # Left out of the results, the participant still saves and submits.
    weight = Weight.objects.create(
        event=case.event,
        participant=Participant.objects.get(event=case.event, member=case.participant),
        included=False,
    )
    left_out = case.client.put(
        base_url,
        {
            "availabilityInperson": schedule_one,
            "submitted": 1,
            "expectedVersion": current_version,
        },
        format="json",
    )
    case.assertEqual(left_out.status_code, 200, left_out.data)
    case.assertEqual(left_out.data["participant"]["submitted"], 1)
    current_version = left_out.data["participant"]["version"]
    weight.included = True
    weight.save(update_fields=["included"])

    # Removed from the event, they cannot.
    Participant.objects.filter(event=case.event, member=case.participant).update(hidden=True)
    removed = case.client.put(
        base_url,
        {
            "availabilityInperson": schedule_zero,
            "expectedVersion": current_version,
        },
        format="json",
    )
    case.assertEqual(removed.status_code, 403)
    case.assertEqual(removed.data["errorCode"], "participant_excluded")
    Participant.objects.filter(event=case.event, member=case.participant).update(hidden=False)

    for status in [
        Event.Status.FINALIZED,
        Event.Status.CLOSED,
        Event.Status.ARCHIVED,
    ]:
        case.event.status = status
        case.event.save(update_fields=["status"])
        locked = case.client.put(
            base_url,
            {
                "availabilityInperson": schedule_zero,
                "expectedVersion": current_version,
            },
            format="json",
        )
        case.assertEqual(locked.status_code, 409)

    case.event.status = Event.Status.ACTIVE
    case.event.response_deadline = timezone.now() - timedelta(seconds=1)
    case.event.save(update_fields=["status", "response_deadline"])
    expired = case.client.put(
        base_url,
        {
            "availabilityInperson": schedule_zero,
            "expectedVersion": current_version,
        },
        format="json",
    )
    case.assertEqual(expired.status_code, 409)

    late_member = create_member("late-lifecycle@example.com")
    case.authenticate(late_member)
    late_join = case.client.post(
        f"/events/participants?code={case.event.code}",
        {},
        format="json",
    )
    case.assertEqual(late_join.status_code, 409)
