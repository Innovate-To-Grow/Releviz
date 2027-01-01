"""Readable times, zones, and meeting methods in event emails."""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

DEADLINE = datetime(2026, 10, 9, 17, 0, tzinfo=UTC)


NEW_YORK = ZoneInfo("America/New_York")


NBSP = "\u00a0"
