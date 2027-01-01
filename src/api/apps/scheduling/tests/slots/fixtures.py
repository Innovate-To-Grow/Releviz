from types import SimpleNamespace


def event(**changes):
    values = {
        "start_minutes": 9 * 60,
        "end_minutes": 10 * 60,
        "slot_minutes": 30,
        "spans_next_day": False,
        "days": [1],
        "day_selection_type": "days_of_week",
        "specific_dates": None,
        "timezone": "UTC",
        "mode": "inperson",
        "location": "",
        "blocked_slots": {},
    }
    values.update(changes)
    return SimpleNamespace(**values)
