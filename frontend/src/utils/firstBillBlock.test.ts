import { describe, expect, it } from 'vitest';
import { showFirstBillAboveFilters } from './firstBillBlock';
import { isFirstRun } from './getStarted';

describe('showFirstBillAboveFilters (Day Book, Cash & Bank, TDS)', () => {
  it('shows with no bill, rows loaded, and none for the chosen filters', () => {
    expect(showFirstBillAboveFilters({ firstRun: true, loaded: true, rowCount: 0 })).toBe(true);
  });

  it('does not show once a row matches: a payment without a bill shows the normal page', () => {
    expect(showFirstBillAboveFilters({ firstRun: true, loaded: true, rowCount: 1 })).toBe(false);
  });

  it('shows again for a period or account with no row, so the filters stay usable', () => {
    const decide = (rowCount: number) => showFirstBillAboveFilters({ firstRun: true, loaded: true, rowCount });
    expect([decide(1), decide(0), decide(2)]).toEqual([false, true, false]);
  });

  it('does not show while rows are loading or after a failed load', () => {
    expect(showFirstBillAboveFilters({ firstRun: true, loaded: false, rowCount: 0 })).toBe(false);
  });

  it('does not show once the company has a bill', () => {
    expect(showFirstBillAboveFilters({ firstRun: false, loaded: true, rowCount: 0 })).toBe(false);
  });

  it('does not show while the bill check is loading or failed', () => {
    for (const lookup of [undefined, null]) {
      expect(showFirstBillAboveFilters({ firstRun: isFirstRun(lookup), loaded: true, rowCount: 0 })).toBe(false);
    }
    expect(showFirstBillAboveFilters({ firstRun: isFirstRun(false), loaded: true, rowCount: 0 })).toBe(true);
  });
});
