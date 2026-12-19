import EmptyState from './EmptyState';
import type { ComponentProps, ReactNode } from 'react';

export const FIRST_BILL_EMPTY = {
  title: 'No bills yet',
  /** Said after what the page will show (#1777). */
  closing: 'Your first bill takes about a minute.',
  button: 'Finish your first bill',
} as const;

/**
 * What each page will show once there is a bill (#1777). One sentence per page,
 * followed by FIRST_BILL_EMPTY.closing. Keep them plain: no accountant's words.
 */
export const FIRST_BILL_PAGE_LINES = {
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
} as const;

export type FirstBillPage = keyof typeof FIRST_BILL_PAGE_LINES;

/** The block's whole sentence for a page. */
export function firstBillLine(page: FirstBillPage): string {
  return `${FIRST_BILL_PAGE_LINES[page]} ${FIRST_BILL_EMPTY.closing}`;
}

/**
 * The empty list of a page for a company with no bill at all (#1584): the same
 * heading and one button back to the composer on every page, and a sentence
 * about what that page will show (#1777). Callers decide when it shows with
 * `isFirstRun(useCompanyHasInvoice())`.
 */
export default function FirstBillEmptyState({ page, onFinish }: { page: FirstBillPage; onFinish: () => void }) {
  return (
    <EmptyState
      title={FIRST_BILL_EMPTY.title}
      message={firstBillLine(page)}
      action={(
        <button type="button" className="button button--primary empty-state__cta" onClick={onFinish}>
          {FIRST_BILL_EMPTY.button}
        </button>
      )}
    />
  );
}

type EmptyOrFirstBillProps = ComponentProps<typeof EmptyState> & {
  /** `isFirstRun(useCompanyHasInvoice())`: unknown or failed lookups are false. */
  firstRun: boolean;
  /** Which page's sentence the block says. */
  page: FirstBillPage;
  onFinish: () => void;
};

/** The page's own empty state, or the shared first-bill block when the company has no bill. */
export function EmptyOrFirstBill({ firstRun, page, onFinish, ...own }: EmptyOrFirstBillProps) {
  return firstRun ? <FirstBillEmptyState page={page} onFinish={onFinish} /> : <EmptyState {...own} />;
}

/**
 * A report page for a company with no bill: its title, and the block in a panel,
 * with nothing to filter or export (#1777). `hero` is the page's own title section.
 */
export function FirstBillOnlyPage({ hero, page, onFinish }: { hero: ReactNode; page: FirstBillPage; onFinish: () => void }) {
  return (
    <div className="page-grid">
      {hero}
      <section className="panel">
        <FirstBillEmptyState page={page} onFinish={onFinish} />
      </section>
    </div>
  );
}
