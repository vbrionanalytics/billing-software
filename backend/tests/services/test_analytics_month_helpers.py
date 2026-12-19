"""Month helpers behind the dashboard and analytics charts (#1769)."""

from datetime import date

import pytest

from src.services.analytics_reports import (
    MONTHS_IN_TREND,
    month_label,
    month_window,
    months_between,
)


def test_month_window_is_oldest_first_and_ends_this_month():
    assert month_window(date(2026, 2, 10), 4) == [(2025, 11), (2025, 12), (2026, 1), (2026, 2)]


@pytest.mark.parametrize("today, months, expected", [
    # Inside one year.
    (date(2026, 6, 30), 3, [(2026, 4), (2026, 5), (2026, 6)]),
    # Starting in January steps back into December of the year before.
    (date(2026, 1, 1), 2, [(2025, 12), (2026, 1)]),
    # A long window crosses two year boundaries.
    (date(2026, 1, 15), 14, [(2024, 12)] + [(2025, m) for m in range(1, 13)] + [(2026, 1)]),
])
def test_month_window_across_year_boundaries(today, months, expected):
    assert month_window(today, months) == expected


def test_month_window_defaults_to_the_trend_length():
    window = month_window(date(2026, 4, 5))
    assert len(window) == MONTHS_IN_TREND
    assert window[0] == (2025, 5)
    assert window[-1] == (2026, 4)


@pytest.mark.parametrize("year, month, expected", [
    (2026, 4, "Apr 26"),
    (2026, 1, "Jan 26"),
    (2025, 12, "Dec 25"),
    # The two-digit year keeps its leading zero.
    (2009, 7, "Jul 09"),
    (2100, 3, "Mar 00"),
])
def test_month_label(year, month, expected):
    assert month_label(year, month) == expected


@pytest.mark.parametrize("from_date, to_date, expected", [
    # Same month: one entry, whatever the days.
    (date(2026, 3, 1), date(2026, 3, 31), [(2026, 3)]),
    (date(2026, 3, 15), date(2026, 3, 15), [(2026, 3)]),
    # Both ends are included, across a year boundary.
    (date(2025, 11, 20), date(2026, 2, 3), [(2025, 11), (2025, 12), (2026, 1), (2026, 2)]),
    (date(2025, 12, 31), date(2026, 1, 1), [(2025, 12), (2026, 1)]),
    # from_date after to_date gives no months.
    (date(2026, 5, 1), date(2026, 4, 30), []),
    (date(2027, 1, 1), date(2026, 12, 31), []),
])
def test_months_between(from_date, to_date, expected):
    assert months_between(from_date, to_date) == expected
