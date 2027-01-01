CONFIGURATION_FIELDS = (
    "name",
    "start_minutes",
    "end_minutes",
    "slot_minutes",
    "spans_next_day",
    "days",
    "mode",
    "location",
    "participant_view_permission",
    "day_selection_type",
    "specific_dates",
    "response_deadline",
    "timezone",
    "reminders_enabled",
    "reminder_hours_before",
    "access_mode",
    "starting_availability",
    "meeting_duration_minutes",
    "blocked_slots",
)
GEOMETRY_FIELDS = {
    "start_minutes",
    "end_minutes",
    "slot_minutes",
    "spans_next_day",
    "days",
    "day_selection_type",
    "specific_dates",
    "timezone",
}
# Blocked slots change results but leave slot indices alone, so they never
# force a participant response reset.
RESULT_FIELDS = GEOMETRY_FIELDS | {
    "mode",
    "meeting_duration_minutes",
    "blocked_slots",
}


def _value(data, key, existing, attribute, default):
    if key in data:
        return data.get(key)
    if existing is not None:
        return getattr(existing, attribute)
    return default
