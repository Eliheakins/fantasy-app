"""The Sleeper players file is pulled once per Eastern day, on game days after the inactives."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from fantasy.stages.sync_sleeper import players_due

ET = ZoneInfo("America/New_York")


def at(day: int, hour: int, minute: int = 0) -> float:
    """A December 2026 Eastern time as a timestamp (Dec 19 is a Saturday, Dec 20 a Sunday)."""
    return datetime(2026, 12, day, hour, minute, tzinfo=ET).timestamp()


def test_no_cache_is_always_due() -> None:
    assert players_due(None, at(20, 9))


@pytest.mark.parametrize(
    ("cached", "now", "due"),
    [
        (at(19, 6), at(20, 9), False),  # Sunday morning keeps Saturday's file
        (at(19, 6), at(20, 11, 41), True),  # Sunday after the 1 pm inactives
        (at(20, 11, 41), at(20, 15), False),  # one pull a day
        (at(20, 11, 41), at(21, 5), False),  # Monday before the morning slot
        (at(20, 11, 41), at(21, 5, 45), True),  # in time for the 06:00 run, which archives it
        (at(23, 5, 45), at(24, 16), True),  # Thursday's 16:00 run reads Thursday's file
        (at(17, 6), at(20, 9), True),  # a file two days old is pulled whatever the hour
    ],
)
def test_pull_waits_for_the_day_slot(cached: float, now: float, due: bool) -> None:
    assert players_due(cached, now) is due
