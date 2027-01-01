"""Shape and validation of participant availability arrays."""

from apps.scheduling.services.slots import event_slot_count


def expected_availability_length(event) -> int:
    return event_slot_count(event)


def starting_availability_value(event) -> int:
    """The slot value every participant starts with: 1 (available) or 0 (busy)."""
    return 1 if event.starting_availability == "available" else 0


def default_availability(event) -> list[int]:
    return [starting_availability_value(event)] * expected_availability_length(event)


def validate_availability(availability, event, label: str):
    if not isinstance(availability, list):
        return f"Invalid {label}: must be an array"
    expected = expected_availability_length(event)
    if len(availability) != expected:
        return f"Invalid {label}: expected {expected} slots, got {len(availability)}"
    if not all(
        not isinstance(value, bool) and isinstance(value, int | float) and 0 <= value <= 1
        for value in availability
    ):
        return f"Invalid {label}: values must be numbers between 0 and 1"
    return None


def availability_updates(data, event):
    """Map supplied channels to participant fields after validating each array."""
    updates = {}
    for field, target in (
        ("availabilityInperson", "availability_inperson"),
        ("availabilityVirtual", "availability_virtual"),
    ):
        if field in data:
            error = validate_availability(data[field], event, field)
            if error:
                return {}, error
            updates[target] = data[field]
    return updates, None
