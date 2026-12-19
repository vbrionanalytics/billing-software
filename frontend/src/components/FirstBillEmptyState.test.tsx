import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyOrFirstBill, FIRST_BILL_PAGE_LINES, firstBillLine, type FirstBillPage } from './FirstBillEmptyState';
import {
  CHALLANS_EMPTY_NO_CHALLANS,
  DUES_EMPTY_FILTERED,
  FEED_EMPTY_NO_INVOICES,
  LIST_EMPTY_FILTERED,
} from '../utils/salesEmptyMessages';
import { LEDGERS_EMPTY } from '../utils/salesEmptyMessages';
import { isFirstRun } from '../utils/getStarted';

function render(hasInvoice: boolean | undefined, message: string, page: FirstBillPage = 'feed') {
  return renderToStaticMarkup(
    <EmptyOrFirstBill firstRun={isFirstRun(hasInvoice)} page={page} onFinish={() => {}} message={message} />,
  );
}

// The sentence each page says before "Your first bill takes about a minute." (#1777).
const PAGE_SENTENCES: Record<FirstBillPage, string> = {
  feed: 'Every bill you make is listed here, to open, share or print again.',
  dues: 'Bills your customers haven’t paid yet show here, with the due date.',
  quotations: 'Price offers you send before a sale are listed here.',
  challans: 'Goods you send before the bill are listed here.',
  creditNotes: 'When a customer returns goods, the credit note is listed here.',
  analytics: 'Your sales month by month and item by item show here.',
  gstr1: 'Your bills fill in your GSTR-1 here, ready to export for filing.',
  gstr3b: 'Your bills and purchases fill in the GSTR-3B figures here, to check before you file.',
  taxLedger: 'The GST on every bill shows here: CGST, SGST and IGST.',
  dayBook: 'Every bill and payment is listed here, day by day.',
  cashBank: 'Money you receive and pay is listed here, with your cash and bank balance.',
  tds: 'When a customer cuts TDS from a payment, it shows here.',
};

describe('the first-bill sentence of each page', () => {
  it('has one for each of the 12 pages, exactly as designed', () => {
    expect(FIRST_BILL_PAGE_LINES).toEqual(PAGE_SENTENCES);
    expect(Object.keys(FIRST_BILL_PAGE_LINES)).toHaveLength(12);
  });

  it.each(Object.entries(PAGE_SENTENCES))('%s says its sentence, then how long the first bill takes', (page, sentence) => {
    const html = render(false, 'its own message', page as FirstBillPage).replace(/&#x27;/g, "'");
    expect(html).toContain(`<p>${sentence} Your first bill takes about a minute.</p>`);
    expect(firstBillLine(page as FirstBillPage)).toBe(`${sentence} Your first bill takes about a minute.`);
    expect(html).not.toContain('Anything you already added');
  });
});

describe('the Ledgers page with no ledger', () => {
  it('speaks of customers and suppliers, not ledgers', () => {
    expect(LEDGERS_EMPTY).toEqual({
      title: 'No customers or suppliers yet',
      line: 'Add the people you sell to and buy from. You need one customer for your first bill.',
      button: 'Add your first customer',
    });
  });
});

// Dues and Delivery Challans (and the Feed) render their empty list through this
// component with their own message (#1584).
describe.each([
  ['Dues', DUES_EMPTY_FILTERED],
  ['Delivery Challans', CHALLANS_EMPTY_NO_CHALLANS],
  ['Invoice Feed', FEED_EMPTY_NO_INVOICES],
  ['a filter that matches nothing', LIST_EMPTY_FILTERED],
])('%s empty list', (_page, message) => {
  it('with no bill at all, says No bills yet with one primary button and not its own message', () => {
    const html = render(false, message);
    expect(html).toContain('<h3 class="empty-state__title">No bills yet</h3>');
    expect(html).toContain('Your first bill takes about a minute.</p>');
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('button button--primary empty-state__cta');
    expect(html).toContain('>Finish your first bill</button>');
    expect(html).not.toContain(message);
  });

  it('with bills, keeps its own message and shows no button', () => {
    const html = render(true, message);
    expect(html).toContain(message.replace(/'/g, '&#x27;'));
    expect(html).not.toContain('No bills yet');
    expect(html).not.toContain('<button');
  });

  it('while the lookup is loading or failed, keeps its own message', () => {
    const html = render(undefined, message);
    expect(html).toContain(message.replace(/'/g, '&#x27;'));
    expect(html).not.toContain('No bills yet');
  });
});
