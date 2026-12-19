import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { describe, expect, it, vi } from 'vitest';
import AnalyticsPage from './AnalyticsPage';
import Gstr1FilingPage from './Gstr1FilingPage';
import Gstr3bWorksheetPage from './Gstr3bWorksheetPage';
import TaxLedgerPage from './TaxLedgerPage';
import DayBookPage from './DayBookPage';
import CashBankPage from './CashBankPage';
import TdsReportPage from './TdsReportPage';
import { FIRST_INVOICE_QUERY_KEY } from '../features/firstInvoiceTour/tourSteps';
import { activeCompanyId } from '../utils/getStarted';
import { firstBillLine, type FirstBillPage } from '../components/FirstBillEmptyState';

vi.mock('../context/FYContext', () => ({
  useFY: () => ({ activeFY: { start_date: '2026-04-01', end_date: '2027-03-31' }, fyList: [] }),
}));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: true, companyRole: 'admin', userRole: 'admin', profileLoaded: true }),
}));
vi.mock('../store/useAuthStore', () => ({
  useAuthStore: { getState: () => ({ token: null, logout: vi.fn() }) },
}));

/** What the "has any bill" lookup holds: true or false once it answered, nothing while loading or after it failed. */
function render(Page: ComponentType, hasInvoice: boolean | undefined) {
  const client = new QueryClient();
  if (hasInvoice !== undefined) {
    client.setQueryData([...FIRST_INVOICE_QUERY_KEY, activeCompanyId()], hasInvoice);
  }
  try {
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <StaticRouter location="/"><Page /></StaticRouter>
      </QueryClientProvider>,
    );
  } finally {
    client.clear();
  }
}

// Analytics, GSTR-1, GSTR-3B and Tax ledger: with no bill there is nothing to filter or export (#1777).
describe.each<[string, ComponentType, FirstBillPage, string, string]>([
  ['Analytics', AnalyticsPage, 'analytics', 'Analytics', 'Month-wise Sales'],
  ['GSTR-1 filing', Gstr1FilingPage, 'gstr1', 'GSTR-1 filing', 'Validate &amp; proceed'],
  ['GSTR-3B worksheet', Gstr3bWorksheetPage, 'gstr3b', 'GSTR-3B worksheet', 'Worksheet, not a return.'],
  ['Tax ledger', TaxLedgerPage, 'taxLedger', 'Tax ledger', 'status-chip'],
])('%s', (_name, Page, page, title, normalMarker) => {
  it('with no bill, shows its title, its sentence and one button, and no filter, figure or export', () => {
    const html = render(Page, false);
    expect(html).toContain(title);
    expect(html).toContain(firstBillLine(page).replace(/'/g, '&#x27;'));
    expect(html).toContain('>No bills yet</h3>');
    expect(html.match(/>Finish your first bill<\/button>/g)).toHaveLength(1);
    expect(html).toContain('<section class="panel">');
    expect(html).not.toMatch(/<input|<select|₹|Export|row</);
    expect(html).not.toContain(normalMarker);
  });

  it('with a bill, is the page as before', () => {
    const html = render(Page, true);
    expect(html).toContain(normalMarker);
    expect(html).not.toContain('No bills yet');
  });

  it('while the bill check is loading or has failed, is the page as before', () => {
    const html = render(Page, undefined);
    expect(html).toContain(normalMarker);
    expect(html).not.toContain('No bills yet');
  });
});

it('Tax ledger keeps its link to GSTR-1 beside the title, and hides the row chip, with no bill', () => {
  const html = render(TaxLedgerPage, false);
  expect(html).toContain('>GSTR-1 filing</a>');
  expect(html).not.toContain('status-chip');
});

// Day Book, Cash & Bank and TDS show the block only once their rows have loaded, and the
// server render has not: loading never reads as "no rows" (#1777).
describe.each<[string, ComponentType]>([
  ['Day book', DayBookPage],
  ['Cash & Bank', CashBankPage],
  ['TDS', TdsReportPage],
])('%s', (_name, Page) => {
  it('shows no block before its rows have loaded, whatever the bill check says', () => {
    for (const hasInvoice of [false, true, undefined]) {
      expect(render(Page, hasInvoice)).not.toContain('No bills yet');
    }
  });
});
