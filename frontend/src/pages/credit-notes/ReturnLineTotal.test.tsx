import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { billedLineAmounts, returnPreviewTotal } from '../../utils/creditNoteAmounts';
import ReturnLineTotal from './ReturnLineTotal';

function invoice(quantity = 2, taxable = 3600, tax = 648, igst = 0, tcs = 0) {
  const item = { id: 11, quantity, taxable_amount: taxable, tax_amount: tax, line_total: taxable + tax };
  return {
    id: 1, taxable_amount: taxable, total_tax_amount: tax, round_off_amount: 0,
    total_amount: taxable + tax + tcs, tcs_amount: tcs, igst_amount: igst, items: [item],
  };
}

function render(inv: ReturnType<typeof invoice>, quantity: number, invalid = false) {
  const selection = { invoice: inv, item: inv.items[0], quantity };
  const line = billedLineAmounts(inv).get(11)!;
  return renderToStaticMarkup(
    <ReturnLineTotal selection={selection} billedLine={line} billedLineTotal={line.lineTotal}
      invalid={invalid} currencyCode="INR" />,
  );
}

describe('return-note line amounts (issue 1707)', () => {
  it('shows the credited amount and original bill for a partial return', () => {
    const html = render(invoice(), 1);
    expect(html).toContain('>Credit</p>');
    expect(html).toContain('<strong>₹2,124.00</strong>');
    expect(html).toContain('of ₹4,248.00');
  });

  it('hides the bill comparison when the whole line is returned', () => {
    const html = render(invoice(), 2);
    expect(html).toContain('<strong>₹4,248.00</strong>');
    expect(html).not.toContain('of ₹');
  });

  it.each([0, Number.NaN])('shows a muted zero for no selected quantity (%s)', (quantity) => {
    const html = render(invoice(), quantity);
    expect(html).toContain('<strong style="color:var(--text-muted)">₹0.00</strong>');
    expect(html).toContain('of ₹4,248.00');
  });

  it('leaves invalid quantities out of the line amount, as the total does', () => {
    const html = render(invoice(), 3, true);
    expect(html).toContain('>₹0.00</strong>');
    expect(html).toContain('of ₹4,248.00');
  });

  it('credits a fractional quantity by its share of the sold quantity', () => {
    expect(render(invoice(1, 100, 18), 0.5)).toContain('<strong>₹59.00</strong>');
  });

  it.each([0, 0.18])('rounds the same as the total, including split GST (IGST=%s)', (igst) => {
    const inv = invoice(2, 0.98, 0.18, igst);
    const total = returnPreviewTotal([{ invoice: inv, item: inv.items[0], quantity: 1 }]);
    expect(total).toBe(igst ? 0.58 : 0.59);
    expect(render(inv, 1)).toContain(`<strong>₹${total.toFixed(2)}</strong>`);
  });

  it('keeps invoice-level TCS out of the line amount', () => {
    const inv = invoice(2, 3600, 648, 0, 42.48);
    expect(returnPreviewTotal([{ invoice: inv, item: inv.items[0], quantity: 1 }])).toBe(2145.24);
    expect(render(inv, 1)).toContain('<strong>₹2,124.00</strong>');
  });
});
