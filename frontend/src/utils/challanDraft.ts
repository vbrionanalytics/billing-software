import type { DeliveryChallanPurpose } from '../types/api';
import { CHALLAN_PURPOSES, DEFAULT_CHALLAN_PURPOSE, newChallanLine, type ChallanFormState, type ChallanLineForm } from './deliveryChallan';

/**
 * The unfinished new delivery challan kept for the form (#870, step 4).
 *
 * Only what the user typed or picked is kept. The challan number is never kept (a number
 * kept for days can clash with one used since then, and a clash would only show at Save),
 * so it comes back as "Auto (next in series)". The date is kept only when the user changed
 * it, so a draft that comes back tomorrow is dated tomorrow. The edit page keeps nothing.
 */

/** The form key in `form_draft:<user>:<company>:<form>`. */
export const NEW_CHALLAN_DRAFT_FORM = 'challan:new';

/** The form's real Save button, which the notice names. */
export const CHALLAN_SAVE_LABEL = 'Save challan';

export const CHALLAN_NOTICE_TITLE = 'We kept your unfinished delivery challan';

export type ChallanDraftLine = {
  productId: string;
  quantity: string;
  unitPrice: string;
  description: string;
};

export type ChallanDraft = {
  ledgerId: string;
  lines: ChallanDraftLine[];
  /** ISO date, only when the user changed it from today's. */
  challanDate: string | null;
  purpose: DeliveryChallanPurpose;
  /** The state the user picked ('' while it is still the default for the customer). */
  placeOfSupply: string;
  shippingSameAsBilling: boolean;
  shippingSelection: string;
  newShippingLabel: string;
  newShippingAddress: string;
  referenceNotes: string;
  /** Null while the terms are still the company's own, which are worked out again on return. */
  termsText: string | null;
};

/** The parts of the form the draft is built from. */
export type ChallanDraftState = {
  form: ChallanFormState;
  /** The state the user picked on this customer, or '' (the page's choice, not the form's field). */
  placeOfSupply: string;
  /** The terms the company would start the form with. */
  defaultTerms: string;
  /** The date the form opened with; a date equal to it is not a user's change. */
  today: string;
};

/** A line only counts once it has an item. */
export function challanDraftFrom(state: ChallanDraftState): ChallanDraft {
  const { form } = state;
  return {
    ledgerId: form.ledgerId,
    lines: form.items
      .filter((line) => line.productId !== '')
      .map((line) => ({ productId: line.productId, quantity: line.quantity, unitPrice: line.unitPrice, description: line.description })),
    challanDate: form.challanDate && form.challanDate !== state.today ? form.challanDate : null,
    purpose: form.purpose,
    placeOfSupply: state.placeOfSupply,
    shippingSameAsBilling: form.shippingSameAsBilling,
    shippingSelection: form.shippingSelection,
    newShippingLabel: form.newShippingLabel,
    newShippingAddress: form.newShippingAddress,
    referenceNotes: form.referenceNotes,
    termsText: form.termsText !== state.defaultTerms ? form.termsText : null,
  };
}

/**
 * Real input: a customer, a line with an item, notes or a typed shipping address. The date,
 * purpose, terms and place of supply alone never count, so an untouched form keeps nothing.
 */
export function hasRealChallanInput(draft: ChallanDraft): boolean {
  return draft.ledgerId !== '' || draft.lines.length > 0 || draft.referenceNotes.trim() !== ''
    || (!draft.shippingSameAsBilling && draft.newShippingAddress.trim() !== '');
}

/** Equal for two drafts exactly when the user has changed nothing between them. */
export function challanDraftSnapshot(draft: ChallanDraft): string {
  return JSON.stringify(draft);
}

const PURPOSES = new Set<string>(CHALLAN_PURPOSES.map((purpose) => purpose.value));

function isDraftLike(value: unknown): value is ChallanDraft {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const text = (field: unknown) => typeof field === 'string';
  return text(v.ledgerId)
    && (v.challanDate === null || text(v.challanDate))
    && text(v.purpose)
    && text(v.placeOfSupply)
    && typeof v.shippingSameAsBilling === 'boolean'
    && text(v.shippingSelection)
    && text(v.newShippingLabel)
    && text(v.newShippingAddress)
    && text(v.referenceNotes)
    && (v.termsText === null || text(v.termsText))
    && Array.isArray(v.lines)
    && v.lines.every((line) => {
      if (!line || typeof line !== 'object') return false;
      const l = line as Record<string, unknown>;
      return text(l.productId) && text(l.quantity) && text(l.unitPrice) && text(l.description);
    });
}

export type RestoredChallan = {
  /** The form fields to put back. The challan number is not among them: it stays blank (Auto). */
  form: Omit<ChallanFormState, 'challanNumber' | 'challanDate' | 'termsText' | 'items' | 'placeOfSupply'>;
  items: ChallanLineForm[];
  /** Null: keep today's date. */
  challanDate: string | null;
  /** Null: keep the company's terms. */
  termsText: string | null;
  /** The picked state, or '' for the customer's default. */
  placeOfSupply: string;
  droppedItems: number;
  customerDropped: boolean;
};

/**
 * The form the draft makes now. A customer or item that no longer exists is left out and
 * counted, so the notice can say so. Null when nothing is left to show.
 */
export function restoreChallanDraft(
  value: unknown,
  existing: { ledgerIds: ReadonlySet<string>; productIds: ReadonlySet<string> },
): RestoredChallan | null {
  if (!isDraftLike(value)) return null;
  const customerDropped = value.ledgerId !== '' && !existing.ledgerIds.has(value.ledgerId);
  const kept = value.lines.filter((line) => existing.productIds.has(line.productId));
  const droppedItems = value.lines.length - kept.length;
  const ledgerId = customerDropped ? '' : value.ledgerId;
  const sameAsBilling = value.shippingSameAsBilling;
  const draft: ChallanDraft = { ...value, ledgerId, lines: kept };
  if (customerDropped) draft.shippingSelection = '';
  if (!hasRealChallanInput(draft)) return null;
  const items = kept.length > 0
    ? kept.map((line, index) => ({ ...newChallanLine(index + 1), productId: line.productId, quantity: line.quantity, unitPrice: line.unitPrice, description: line.description }))
    : [newChallanLine(1)];
  return {
    form: {
      ledgerId,
      purpose: PURPOSES.has(value.purpose) ? value.purpose : DEFAULT_CHALLAN_PURPOSE,
      shippingSameAsBilling: sameAsBilling,
      shippingSelection: customerDropped ? '' : value.shippingSelection,
      newShippingLabel: customerDropped ? '' : value.newShippingLabel,
      newShippingAddress: customerDropped ? '' : value.newShippingAddress,
      referenceNotes: value.referenceNotes,
    },
    items,
    challanDate: value.challanDate,
    termsText: value.termsText,
    placeOfSupply: customerDropped ? '' : value.placeOfSupply,
    droppedItems,
    customerDropped,
  };
}

/**
 * A saved address that has been deleted since is not on the list any more: its text stays
 * on the form and is edited as a new one, as when an old challan is edited.
 */
export function settledShippingSelection(selection: string, savedAddressIds: readonly number[]): string {
  if (selection === '' || selection === '__new__') return selection;
  return savedAddressIds.some((id) => String(id) === selection) ? selection : '__new__';
}
