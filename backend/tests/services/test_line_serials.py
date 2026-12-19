"""Serial numbers shared over the lines of one bill (#1369, #1770)."""

from decimal import Decimal
from types import SimpleNamespace

import pytest

from src.services.line_serials import serials_by_line, split_over_lines


@pytest.mark.parametrize("codes, quantities, expected", [
    # Each line takes its whole quantity, in order.
    (["A", "B", "C"], [2, 1], [["A", "B"], ["C"]]),
    # The last line takes whatever is left over, so no serial is lost.
    (["A", "B", "C", "D"], [1, 1], [["A"], ["B", "C", "D"]]),
    # A single line takes them all, whatever its quantity.
    (["A", "B", "C"], [1], [["A", "B", "C"]]),
    # No lines, no shares.
    (["A", "B"], [], []),
    # A decimal quantity counts as its whole number, None as 0.
    (["A", "B", "C"], [Decimal("1.9"), 2], [["A"], ["B", "C"]]),
    (["A", "B", "C"], ["2.5", 1], [["A", "B"], ["C"]]),
    (["A", "B"], [None, 1], [[], ["A", "B"]]),
])
def test_split_over_lines(codes, quantities, expected):
    assert split_over_lines(codes, quantities) == expected


def test_split_over_lines_never_puts_a_serial_on_two_lines():
    shares = split_over_lines(["A", "B", "C", "D", "E"], [2, 2, 1])
    flat = [code for share in shares for code in share]
    assert flat == ["A", "B", "C", "D", "E"]
    assert len(flat) == len(set(flat))


def _line(product_id, quantity, billed_serials=None):
    return SimpleNamespace(product_id=product_id, quantity=quantity, billed_serials=billed_serials)


def test_serials_by_line_gives_a_single_line_its_whole_pool():
    items = [_line(1, 1), _line(2, 3)]
    assert serials_by_line(items, {1: ["A", "B"], 2: ["X"]}) == [["A", "B"], ["X"]]


def test_serials_by_line_uses_each_lines_own_record():
    items = [_line(1, 1, ["B"]), _line(1, 1, ["A"])]
    assert serials_by_line(items, {1: ["A", "B"]}) == [["B"], ["A"]]


def test_serials_by_line_shares_the_pool_when_records_repeat_a_serial():
    # The #1369 bug saved the same serials on both lines; share the pool instead.
    items = [_line(1, 2, ["A", "B"]), _line(1, 1, ["A", "B"])]
    assert serials_by_line(items, {1: ["A", "B", "C"]}) == [["A", "B"], ["C"]]


def test_serials_by_line_shares_the_pool_when_a_record_is_missing():
    items = [_line(1, 1, ["A"]), _line(1, 2)]
    assert serials_by_line(items, {1: ["A", "B", "C"]}) == [["A"], ["B", "C"]]


def test_serials_by_line_without_serials():
    assert serials_by_line([_line(1, 1), _line(2, 1)], None) == [[], []]
