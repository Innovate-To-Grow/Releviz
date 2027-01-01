from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.scheduling.services.event_settings.fields import _value
from apps.scheduling.services.events.types import EventManagementError


def _reminder_settings(data, existing):
    if "responseDeadline" in data:
        raw_deadline = data.get("responseDeadline")
        if raw_deadline:
            response_deadline = parse_datetime(str(raw_deadline))
            if response_deadline is None:
                raise EventManagementError("responseDeadline must be an ISO datetime")
            if timezone.is_naive(response_deadline):
                response_deadline = timezone.make_aware(response_deadline)
        else:
            response_deadline = None
    else:
        response_deadline = existing.response_deadline if existing is not None else None

    reminders_enabled = _value(
        data,
        "remindersEnabled",
        existing,
        "reminders_enabled",
        True,
    )
    if not isinstance(reminders_enabled, bool):
        raise EventManagementError("remindersEnabled must be a boolean")
    reminder_hours_before = _value(
        data,
        "reminderHoursBefore",
        existing,
        "reminder_hours_before",
        24,
    )
    if isinstance(reminder_hours_before, bool):
        raise EventManagementError("reminderHoursBefore must be an integer")
    try:
        reminder_hours_before = int(reminder_hours_before)
    except (TypeError, ValueError) as exc:
        raise EventManagementError("reminderHoursBefore must be an integer") from exc
    if reminder_hours_before < 0 or reminder_hours_before > 720:
        raise EventManagementError("reminderHoursBefore must be between 0 and 720")
    return response_deadline, reminders_enabled, reminder_hours_before
