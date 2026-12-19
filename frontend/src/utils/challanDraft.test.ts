import fs from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import KeptDraftNotice from '../components/KeptDraftNotice';
import {
  CHALLAN_NOTICE_TITLE,
  CHALLAN_SAVE_LABEL,
  NEW_CHALLAN_DRAFT_FORM,
  challanDraftFrom,
  challanDraftSnapshot,
  hasRealChallanInput,
  restoreChallanDraft,
  settledShippingSelection,
  type ChallanDraft,
} from './challanDraft';
import { initialChallanForm, newChallanLine, type ChallanFormState } from './deliveryChallan';
import {
  clearAllFormDrafts,
  clearFormDraft,
  FORM_DRAFT_MAX_AGE_MS,
  formDraftKey,
  readFormDraft,
  writeFormDraft,
  type ListableStorage,
} from './formDraft';

const today = '2026-12-14';

function fakeStorage(): ListableStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
    get length() { return data.size; },
    key: (index) => Array.from(data.keys())[index] ?? null,
  };
}

const formWith = (over: Partial<ChallanFormState> = {}): ChallanFormState => ({ ...initialChallanForm(today), ...over });
const line = (id: number, productId: string, over = {}) => ({ ...newChallanLine(id), productId, ...over });
const draftOf = (over: Partial<ChallanFormState> = {}, extra: { placeOfSupply?: string; defaultTerms?: string } = {}) => challanDraftFrom({
  form: formWith(over), placeOfSupply: '', defaultTerms: '', today, ...extra,
});
const existing = { ledgerIds: new Set(['4']), productIds: new Set(['9', '10']) };

describe('what is kept', () => {
  it('uses its own key, one per user and company', () => {
    expect(NEW_CHALLAN_DRAFT_FORM).toBe('challan:new');
    expect(formDraftKey(7, 3, NEW_CHALLAN_DRAFT_FORM)).toBe('form_draft:7:3:challan:new');
    expect(formDraftKey(8, 3, NEW_CHALLAN_DRAFT_FORM)).not.toBe(formDraftKey(7, 3, NEW_CHALLAN_DRAFT_FORM));
    expect(formDraftKey(7, 4, NEW_CHALLAN_DRAFT_FORM)).not.toBe(formDraftKey(7, 3, NEW_CHALLAN_DRAFT_FORM));
  });

  it('keeps the customer, lines, purpose, place of supply, shipping, notes and terms', () => {
    const draft = draftOf({
      ledgerId: '4',
      items: [line(1, '9', { quantity: '3', unitPrice: '55', description: 'Box 2' }), line(2, '')],
      purpose: 'job_work',
      shippingSameAsBilling: false,
      shippingSelection: '__new__',
      newShippingLabel: 'Warehouse',
      newShippingAddress: '12 Dock Rd',
      referenceNotes: 'PO 14',
      termsText: '1. Own terms',
    }, { placeOfSupply: '27', defaultTerms: '1. Company terms' });
    expect(draft).toEqual({
      ledgerId: '4',
      lines: [{ productId: '9', quantity: '3', unitPrice: '55', description: 'Box 2' }],
      challanDate: null,
      purpose: 'job_work',
      placeOfSupply: '27',
      shippingSameAsBilling: false,
      shippingSelection: '__new__',
      newShippingLabel: 'Warehouse',
      newShippingAddress: '12 Dock Rd',
      referenceNotes: 'PO 14',
      termsText: '1. Own terms',
    });
  });

  it('drops a typed challan number: it is not in the draft, and does not come back', () => {
    const draft = draftOf({ ledgerId: '4', challanNumber: 'DC/77' });
    expect(JSON.stringify(draft)).not.toContain('DC/77');
    expect(Object.keys(draft)).not.toContain('challanNumber');
    // Even a hand-edited draft cannot bring one back.
    const restored = restoreChallanDraft({ ...draft, challanNumber: 'DC/77' }, existing);
    expect(restored).not.toBeNull();
    expect(JSON.stringify(restored)).not.toContain('DC/77');
  });

  it('keeps the date only when the user changed it', () => {
    expect(draftOf({ ledgerId: '4' }).challanDate).toBeNull();
    expect(draftOf({ ledgerId: '4', challanDate: '2026-12-01' }).challanDate).toBe('2026-12-01');
  });

  it('keeps the company terms as "unchanged", so they are worked out again on return', () => {
    expect(draftOf({ ledgerId: '4', termsText: '1. Same' }, { defaultTerms: '1. Same' }).termsText).toBeNull();
    // A cleared box is a choice, and is kept as cleared.
    expect(draftOf({ ledgerId: '4', termsText: '' }, { defaultTerms: '1. Same' }).termsText).toBe('');
  });

  it('keeps no line ids', () => {
    expect(JSON.stringify(draftOf({ ledgerId: '4', items: [line(5, '9')] }))).not.toContain('"id"');
  });
});

describe('what counts as real input', () => {
  it('an untouched form does not', () => {
    expect(hasRealChallanInput(draftOf())).toBe(false);
  });
  it('the date, purpose, terms and number alone do not', () => {
    expect(hasRealChallanInput(draftOf({ challanDate: '2026-12-01' }))).toBe(false);
    expect(hasRealChallanInput(draftOf({ purpose: 'exhibition' }))).toBe(false);
    expect(hasRealChallanInput(draftOf({ termsText: 'x' }))).toBe(false);
    expect(hasRealChallanInput(draftOf({ challanNumber: 'DC/1' }))).toBe(false);
  });
  it('a customer, a line with an item, notes or a typed address do', () => {
    expect(hasRealChallanInput(draftOf({ ledgerId: '4' }))).toBe(true);
    expect(hasRealChallanInput(draftOf({ items: [line(1, '9')] }))).toBe(true);
    expect(hasRealChallanInput(draftOf({ referenceNotes: 'PO 14' }))).toBe(true);
    expect(hasRealChallanInput(draftOf({ shippingSameAsBilling: false, newShippingAddress: '12 Dock Rd' }))).toBe(true);
  });
  it('spaces alone do not, and a typed item name that is not picked does not', () => {
    expect(hasRealChallanInput(draftOf({ referenceNotes: '   ' }))).toBe(false);
    expect(hasRealChallanInput(draftOf({ items: [line(1, '', { description: 'Pen' })] }))).toBe(false);
  });
  it('the snapshot is equal exactly when nothing changed', () => {
    expect(challanDraftSnapshot(draftOf({ ledgerId: '4' }))).toBe(challanDraftSnapshot(draftOf({ ledgerId: '4' })));
    expect(challanDraftSnapshot(draftOf({ ledgerId: '4' }))).not.toBe(challanDraftSnapshot(draftOf({ ledgerId: '5' })));
  });
});

describe('restoring', () => {
  const stored = (): ChallanDraft => draftOf({
    ledgerId: '4', items: [line(1, '9', { quantity: '3', unitPrice: '55' }), line(2, '10')], referenceNotes: 'PO 14', purpose: 'own_use',
  }, { placeOfSupply: '27' });

  it('brings back the customer, lines, notes, purpose and place of supply', () => {
    const restored = restoreChallanDraft(stored(), existing);
    expect(restored?.form).toMatchObject({ ledgerId: '4', referenceNotes: 'PO 14', purpose: 'own_use', shippingSameAsBilling: true });
    expect(restored?.items.map((item) => [item.id, item.productId, item.quantity, item.unitPrice])).toEqual([[1, '9', '3', '55'], [2, '10', '1', '']]);
    expect(restored?.placeOfSupply).toBe('27');
    expect(restored?.droppedItems).toBe(0);
    expect(restored?.customerDropped).toBe(false);
  });

  it('gives a blank challan number: the form has no number field in what is restored', () => {
    const restored = restoreChallanDraft(stored(), existing);
    expect(restored && 'challanNumber' in restored.form).toBe(false);
  });

  it('dates: a changed date comes back, an unchanged one is today (null)', () => {
    expect(restoreChallanDraft({ ...stored(), challanDate: '2026-12-01' }, existing)?.challanDate).toBe('2026-12-01');
    expect(restoreChallanDraft(stored(), existing)?.challanDate).toBeNull();
  });

  it('leaves out an item that is gone, counts it, and says so in the notice lines', () => {
    const restored = restoreChallanDraft(stored(), { ...existing, productIds: new Set(['9']) });
    expect(restored?.items.map((item) => item.productId)).toEqual(['9']);
    expect(restored?.droppedItems).toBe(1);
  });

  it('leaves out a customer that is gone, and the address and place that went with them', () => {
    const draft = { ...stored(), shippingSameAsBilling: false, shippingSelection: '12', newShippingLabel: 'W', newShippingAddress: 'A' };
    const restored = restoreChallanDraft(draft, { ...existing, ledgerIds: new Set() });
    expect(restored?.customerDropped).toBe(true);
    expect(restored?.form).toMatchObject({ ledgerId: '', shippingSelection: '', newShippingAddress: '' });
    expect(restored?.placeOfSupply).toBe('');
  });

  it('gives one empty line, not none, when every item is gone but notes remain', () => {
    const restored = restoreChallanDraft(stored(), { ...existing, productIds: new Set() });
    expect(restored?.items).toHaveLength(1);
    expect(restored?.items[0].productId).toBe('');
  });

  it('gives nothing when nothing is left', () => {
    const only = draftOf({ ledgerId: '4', items: [line(1, '9')] });
    expect(restoreChallanDraft(only, { ledgerIds: new Set(), productIds: new Set() })).toBeNull();
  });

  it('rejects text that is not a draft, and an unknown purpose falls back to the default', () => {
    expect(restoreChallanDraft(null, existing)).toBeNull();
    expect(restoreChallanDraft({ ledgerId: 4 }, existing)).toBeNull();
    expect(restoreChallanDraft({ ...stored(), lines: 'x' }, existing)).toBeNull();
    expect(restoreChallanDraft({ ...stored(), purpose: 'nope' }, existing)?.form.purpose).toBe('supply_on_approval');
  });

  it('a saved address that has since been deleted is edited as a new one', () => {
    expect(settledShippingSelection('12', [3, 4])).toBe('__new__');
    expect(settledShippingSelection('3', [3, 4])).toBe('3');
    expect(settledShippingSelection('', [])).toBe('');
    expect(settledShippingSelection('__new__', [])).toBe('__new__');
  });
});

describe('keeping, expiry, save, Start fresh, logout and Cancel', () => {
  const key = formDraftKey(7, 3, NEW_CHALLAN_DRAFT_FORM);
  const draft = draftOf({ ledgerId: '4', items: [line(1, '9')] });

  it('saves and reads back, with the time it was saved', () => {
    const storage = fakeStorage();
    writeFormDraft(key, draft, storage, 1000);
    expect(readFormDraft<ChallanDraft>(key, storage, 2000)).toEqual({ savedAt: 1000, value: draft });
  });

  it('is dropped after 7 days, kept at 7 days', () => {
    const storage = fakeStorage();
    writeFormDraft(key, draft, storage, 1000);
    expect(readFormDraft(key, storage, 1000 + FORM_DRAFT_MAX_AGE_MS)).not.toBeNull();
    expect(readFormDraft(key, storage, 1000 + FORM_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it('logout clears it with every other kept draft', () => {
    const storage = fakeStorage();
    writeFormDraft(key, draft, storage);
    writeFormDraft(formDraftKey(7, 3, 'invoice:new'), { a: 1 }, storage);
    clearAllFormDrafts(storage);
    expect(storage.data.size).toBe(0);
  });

  it('a form with no real input clears the draft it replaces (what the page does on its write)', () => {
    const storage = fakeStorage();
    writeFormDraft(key, draft, storage);
    const emptied = draftOf();
    if (!hasRealChallanInput(emptied)) clearFormDraft(key, storage);
    expect(storage.data.size).toBe(0);
  });

  describe('the page', () => {
    const page = fs.readFileSync(path.resolve(__dirname, '../pages/DeliveryChallanFormPage.tsx'), 'utf8');
    const block = (name: string) => {
      const start = page.indexOf(`function ${name}(`);
      expect(start, name).toBeGreaterThan(0);
      return page.slice(start, page.indexOf('\n  }\n', start));
    };

    it('keeps nothing on the edit page: no key, so nothing is read, written or cleared', () => {
      expect(page).toContain('const draftKey = isEditing ? null : formDraftKey(draftUserId, activeCompanyId(), NEW_CHALLAN_DRAFT_FORM);');
      expect(page).toContain('const draftReady = !isEditing &&');
    });

    it('Save clears the draft, only for a new challan, and stops later writes', () => {
      const onSuccess = page.slice(page.indexOf('onSuccess: async (saved) => {'), page.indexOf('navigate(\'/delivery-challans\''));
      expect(onSuccess).toContain('if (!isEditing) {');
      expect(onSuccess).toContain('draftDoneRef.current = true;');
      expect(onSuccess).toContain('clearFormDraft(draftKey, localDraftStorage());');
      expect(block('flushDraft')).toContain('draftDoneRef.current');
    });

    it('Start fresh clears the draft and the notice', () => {
      const body = block('startFresh');
      expect(body).toContain('clearFormDraft(draftKey, localDraftStorage());');
      expect(body).toContain('setKeptNotice(null);');
    });

    it('Cancel is a plain link that clears nothing, and leaving writes the last edit', () => {
      expect(page).toContain('<Link className="button button--secondary" to="/delivery-challans">Cancel</Link>');
      const unmount = page.slice(page.indexOf("const onPageHide = () => flushDraft();"), page.indexOf('/* The notice goes as soon'));
      expect(unmount).toContain('flushDraft();');
      expect(unmount).not.toContain('clearFormDraft');
      expect(page).not.toMatch(/Cancel[^\n]*clearFormDraft|clearFormDraft[^\n]*Cancel/);
      expect(page).not.toContain('confirm(');
    });

    it('shows the notice every time a kept draft fills the form, and hides it once the form changes', () => {
      expect(page).not.toContain('Shown');
      expect(page).toContain('setKeptNotice({ savedAt: kept.savedAt');
      expect(page).toContain('!keptNoticeStays(keptNotice.snapshot, currentDraftSnapshot, draftKey !== null)');
    });
  });
});

describe('the notice', () => {
  const html = (savedAt: number) => renderToString(createElement(KeptDraftNotice, {
    title: CHALLAN_NOTICE_TITLE,
    savedAt,
    saveLabel: CHALLAN_SAVE_LABEL,
    droppedItems: 0,
    customerDropped: false,
    onStartFresh: () => {},
  }));

  it('has the agreed wording, with the form\'s real Save button label', () => {
    const out = html(Date.now());
    expect(CHALLAN_NOTICE_TITLE).toBe('We kept your unfinished delivery challan');
    expect(out).toContain('We kept your unfinished delivery challan');
    expect(out).toContain('Check it, then tap <strong>Save challan</strong>.');
    expect(out).toContain('Start fresh');
    expect(out).toContain('data-testid="kept-draft-notice"');
    expect(out).toContain('link-button--tap');
    const page = fs.readFileSync(path.resolve(__dirname, '../pages/DeliveryChallanFormPage.tsx'), 'utf8');
    expect(page).toContain("{saveMutation.isPending ? 'Saving…' : CHALLAN_SAVE_LABEL}");
  });

  it('renders again for the same draft on a second open', () => {
    const savedAt = Date.now() - 3 * 60 * 60 * 1000;
    expect(html(savedAt)).toBe(html(savedAt));
    expect(html(savedAt)).toContain('We kept your unfinished delivery challan');
  });
});
