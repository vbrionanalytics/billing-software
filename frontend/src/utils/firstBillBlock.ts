/**
 * Whether Day Book, Cash & Bank and TDS show the "No bills yet" block above their
 * filters (#1777). A payment can exist without a bill, so these pages keep their
 * filters and show the block only while there are no rows for the chosen filters.
 *
 * - `firstRun`: `isFirstRun(useCompanyHasInvoice())`, false while that is loading or failed.
 * - `loaded`: the rows were fetched without error and no fetch is running. A failed or
 *   running load is never read as "no rows", so it never looks like a first run.
 * - `rowCount`: the rows the page shows for the chosen filters.
 */
export function showFirstBillAboveFilters({
  firstRun,
  loaded,
  rowCount,
}: {
  firstRun: boolean;
  loaded: boolean;
  rowCount: number;
}): boolean {
  return firstRun && loaded && rowCount === 0;
}
