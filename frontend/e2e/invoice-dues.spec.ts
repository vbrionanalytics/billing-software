import { test, expect } from '@playwright/test';

test('Dues keeps all three bill actions on screen at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('token', 'dues-fixture'));
  const company = { id: 1, name: 'Demo Store', currency_code: 'INR', is_active: true };
  const ledger = { id: 1, name: 'Meera Shah', phone_number: '9876543210' };
  const bill = {
    id: 1, invoice_number: 'INV-001', voucher_type: 'sales', status: 'active',
    ledger_id: ledger.id, ledger_name: ledger.name, ledger,
    payment_status: 'unpaid', total_amount: 800, outstanding_amount: 800,
    due_date: '2026-03-05', due_in_days: 0,
  };
  const invoices = { items: [bill], total: 1, total_pages: 1 };
  const responses: Record<string, unknown> = {
    '/api/auth/me': { id: 1, email: 'dues@example.test', role: 'admin', active_company_id: 1 },
    '/api/company': company,
    '/api/company/companies': [company],
    '/api/company/companies/capability': { can_create_company: false },
    '/api/financial-years': [],
    '/api/marketplace/connection': { status: 'disconnected' },
    '/api/ledgers': { items: [ledger], total: 1, total_pages: 1 },
    '/api/invoices': invoices,
    '/api/invoices/dues': invoices,
    '/api/invoices/dues/ageing': {
      as_of_date: bill.due_date, total_invoice_count: 1, total_remaining: 800,
      buckets: [{ key: 'not_yet_due', label: 'Not yet due', invoice_count: 1, total_remaining: 800 }],
    },
  };
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, '');
    return path in responses ? route.fulfill({ json: responses[path] }) : route.fulfill({ status: 404 });
  });

  await page.goto('/invoice-dues');
  const reminder = page.getByRole('link', { name: /WhatsApp reminder/ });
  const payment = page.getByRole('button', { name: /Payment received/ });
  const view = page.getByRole('button', { name: 'View bill' });
  await expect(reminder).toBeVisible();
  await expect(payment).toBeVisible();
  await expect(view).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  const rowWidth = (await reminder.boundingBox())!.width;
  const actions = payment.or(view);
  await expect(actions).toHaveText(['Payment received', 'View bill']);
  // Measure both buttons in the same frame while the page slides into place.
  const [first, second] = await actions.evaluateAll((buttons) =>
    buttons.map((button) => {
      const { width, height, top, bottom } = button.getBoundingClientRect();
      return { width, height, top, bottom };
    }),
  );
  expect(first.width).toBe(rowWidth);
  expect(second.width).toBe(rowWidth);
  expect(first.height).toBeGreaterThanOrEqual(44);
  expect(second.height).toBeGreaterThanOrEqual(44);
  expect(second.top - first.bottom).toBe(8);
});
