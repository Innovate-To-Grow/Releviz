from datetime import date

from apps.scheduling.services.event_settings.fields import _value
from apps.scheduling.services.events.types import EventManagementError
from apps.scheduling.services.slots import (
    MAX_SPECIFIC_DATES,
    SlotConfigurationError,
    format_time_value,
    parse_time_value,
)


def _daily_window(data, existing):
    if "startHour" in data or "endHour" in data:
        raise EventManagementError("Use startTime and endTime in HH:MM format.")
    raw_start = (
        data.get("startTime")
        if "startTime" in data
        else format_time_value(existing.start_minutes)
        if existing is not None
        else "09:00"
    )
    raw_end = (
        data.get("endTime")
        if "endTime" in data
        else format_time_value(existing.end_minutes)
        if existing is not None
        else "17:00"
    )
    try:
        start_minutes = parse_time_value(raw_start, "startTime")
        end_minutes = parse_time_value(raw_end, "endTime")
    except SlotConfigurationError as exc:
        raise EventManagementError(str(exc)) from exc
    if start_minutes == end_minutes:
        raise EventManagementError("Event start and end times must be different.")
    spans_next_day = end_minutes < start_minutes

    slot_minutes = _value(data, "slotMinutes", existing, "slot_minutes", 30)
    if (
        isinstance(slot_minutes, bool)
        or not isinstance(slot_minutes, int)
        or slot_minutes not in {15, 30}
    ):
        raise EventManagementError("slotMinutes must be 15 or 30.")
    return start_minutes, end_minutes, spans_next_day, slot_minutes


def _day_selection(data, existing):
    day_selection_type = str(
        _value(data, "daySelectionType", existing, "day_selection_type", "days_of_week")
        or "days_of_week"
    )
    if day_selection_type not in {"days_of_week", "specific_dates"}:
        raise EventManagementError("Invalid daySelectionType")
    if day_selection_type == "specific_dates":
        if "specificDates" in data:
            specific_dates = data.get("specificDates")
        elif existing is not None and existing.day_selection_type == "specific_dates":
            specific_dates = existing.specific_dates
        else:
            specific_dates = None
        if not isinstance(specific_dates, list) or not specific_dates:
            raise EventManagementError("specificDates must be a non-empty array")
        if len(specific_dates) > MAX_SPECIFIC_DATES:
            raise EventManagementError(
                f"specificDates may contain at most {MAX_SPECIFIC_DATES} dates"
            )
        parsed_dates = []
        try:
            for item in specific_dates:
                parsed = date.fromisoformat(item)
                if parsed.isoformat() != item:
                    raise ValueError
                parsed_dates.append(item)
        except (TypeError, ValueError) as exc:
            raise EventManagementError(
                "specificDates must be ISO date strings (YYYY-MM-DD)"
            ) from exc
        if len(set(parsed_dates)) != len(parsed_dates):
            raise EventManagementError("specificDates must not contain duplicates")
        specific_dates = sorted(parsed_dates)
        selected_days = []
    else:
        specific_dates = None
        if "days" in data:
            selected_days = data.get("days")
        elif existing is not None and existing.day_selection_type == "days_of_week":
            selected_days = existing.days
        else:
            selected_days = [1, 2, 3, 4, 5]
        if (
            not isinstance(selected_days, list)
            or not selected_days
            or any(
                isinstance(day, bool) or not isinstance(day, int) or day < 0 or day > 6
                for day in selected_days
            )
        ):
            raise EventManagementError("days must be a non-empty array of integers 0-6")
        selected_days = sorted(set(selected_days))
    return day_selection_type, selected_days, specific_dates
