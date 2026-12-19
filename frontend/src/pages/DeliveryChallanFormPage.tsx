import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { getApiErrorMessage } from '../api/client';
import LedgerCombobox from '../components/LedgerCombobox';
import LoadingState from '../components/LoadingState';
import PlaceOfSupplyField from '../components/PlaceOfSupplyField';
import ProductCombobox from '../components/ProductCombobox';
import KeptDraftNotice from '../components/KeptDraftNotice';
import StatusToasts from '../components/StatusToasts';
import {
  createDeliveryChallan,
  fetchDeliveryChallanById,
  updateDeliveryChallan,
} from '../features/deliveryChallans/api';
import { deliveryChallanQueryKeys } from '../features/deliveryChallans/queryKeys';
import {
  fetchCompanyProfile,
  fetchLedgerAddresses,
  fetchLedgers,
  fetchProducts,
} from '../features/invoices/api';
import {
  CHALLAN_PURPOSES,
  buildChallanPayload,
  challanLineTaxable,
  challanLineTaxText,
  challanProducts,
  challanSavedMessage,
  challanToFormState,
  challanTotalValue,
  challanFormView,
  initialChallanForm,
  newChallanLine,
  parseChallanRouteId,
  showChallanPlaceOfSupply,
  termsToText,
  validateChallanForm,
  type ChallanFormState,
  type ChallanLineForm,
} from '../utils/deliveryChallan';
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
} from '../utils/challanDraft';
import { toIsoDate } from '../utils/dateRanges';
import { clearFormDraft, formDraftKey, localDraftStorage, readFormDraft, writeFormDraft } from '../utils/formDraft';
import { keptNoticeStays } from '../utils/newInvoiceDraft';
import { useAuthStore } from '../store/useAuthStore';
import { activeCompanyId } from '../utils/getStarted';
import formatCurrency from '../utils/formatting';
import { resolvePlaceOfSupply, type PlaceOfSupplyChoice } from '../utils/gstStates';
import { withLedger } from '../utils/typedLedgerMatch';
import { autoPickedPrice, priceAfterUnpick } from './invoices/typedItem';
import type { DeliveryChallanPurpose, Ledger } from '../types/api';

export default function DeliveryChallanFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const params = useParams<{ id: string }>();
  const editingId = parseChallanRouteId(params.id);
  const isEditing = editingId !== null;
  const validEditingId = isEditing && !Number.isNaN(editingId);

  const [draftToday] = useState(() => toIsoDate(new Date()));
  const [form, setForm] = useState<ChallanFormState>(() => initialChallanForm(draftToday));
  const [placeChoice, setPlaceChoice] = useState<PlaceOfSupplyChoice | null>(null);
  const [error, setError] = useState('');
  /** Bumped by Start fresh so the customer and item boxes start empty. */
  const [freshStart, setFreshStart] = useState(0);
  const nextLineId = useRef(2);
  const loadedFor = useRef<number | 'new' | null>(null);

  const productsQuery = useQuery({ queryKey: ['challan-form', 'products'], queryFn: fetchProducts });
  const ledgersQuery = useQuery({ queryKey: ['challan-form', 'ledgers'], queryFn: fetchLedgers });
  const companyQuery = useQuery({ queryKey: ['challan-form', 'company'], queryFn: fetchCompanyProfile });
  const challanQuery = useQuery({
    queryKey: deliveryChallanQueryKeys.detail(editingId ?? 0),
    queryFn: () => fetchDeliveryChallanById(editingId as number),
    enabled: validEditingId,
    refetchOnMount: 'always',
  });
  const addressesQuery = useQuery({
    queryKey: ['challan-form', 'addresses', form.ledgerId],
    queryFn: () => fetchLedgerAddresses(Number(form.ledgerId)),
    enabled: Boolean(form.ledgerId),
  });

  const products = useMemo(() => challanProducts(productsQuery.data ?? []), [productsQuery.data]);
  /* A customer found by search is not in the loaded 500: kept here so its GSTIN sets the place of supply (#1351). */
  const [searchedLedgers, setSearchedLedgers] = useState<Ledger[]>([]);
  const loadedLedgers = ledgersQuery.data;
  const ledgers = useMemo(() => {
    return searchedLedgers.reduce<Ledger[]>((list, found) => withLedger(list, found), loadedLedgers ?? []);
  }, [loadedLedgers, searchedLedgers]);
  const company = companyQuery.data;
  const addresses = addressesQuery.data ?? [];
  const selectedLedger = ledgers.find((ledger) => String(ledger.id) === form.ledgerId);

  // Editing: fill the form from the saved challan, once per challan.
  const challan = challanQuery.data;
  useEffect(() => {
    if (!isEditing || !challan || challan.status !== 'open' || loadedFor.current === challan.id) return;
    loadedFor.current = challan.id;
    const state = challanToFormState(challan);
    nextLineId.current = state.items.length + 1;
    setForm(state);
    if (challan.place_of_supply) {
      setPlaceChoice({ ledgerId: String(challan.ledger_id), code: challan.place_of_supply });
    }
  }, [isEditing, challan]);

  // New challan: start the terms from the company's own, once.
  useEffect(() => {
    if (isEditing || !company || loadedFor.current === 'new') return;
    loadedFor.current = 'new';
    setForm((current) => ({ ...current, termsText: current.termsText || termsToText(company.terms ?? []) }));
  }, [isEditing, company]);

  const placeOfSupply = resolvePlaceOfSupply(placeChoice, form.ledgerId, company?.gst, selectedLedger?.gst);
  const total = challanTotalValue(form.items, products);
  const currencyCode = company?.currency_code || 'INR';

  function patch(update: Partial<ChallanFormState>) {
    setForm((current) => ({ ...current, ...update }));
  }

  function updateLine(id: number, update: Partial<ChallanLineForm>) {
    setForm((current) => ({
      ...current,
      items: current.items.map((line) => (line.id === id ? { ...line, ...update } : line)),
    }));
  }

  function addLine() {
    const id = nextLineId.current++;
    setForm((current) => ({ ...current, items: [...current.items, newChallanLine(id)] }));
  }

  function removeLine(id: number) {
    setForm((current) => ({
      ...current,
      items: current.items.length > 1 ? current.items.filter((line) => line.id !== id) : current.items,
    }));
  }

  /* An unfinished new challan is kept in the browser (#870, step 4). The edit page keeps nothing. */
  const draftUserId = useAuthStore((state) => state.userId);
  const draftKey = isEditing ? null : formDraftKey(draftUserId, activeCompanyId(), NEW_CHALLAN_DRAFT_FORM);
  const defaultTerms = termsToText(company?.terms ?? []);
  const currentDraft: ChallanDraft = challanDraftFrom({
    form,
    placeOfSupply: placeChoice && placeChoice.ledgerId === form.ledgerId ? placeChoice.code : '',
    defaultTerms,
    today: draftToday,
  });
  const currentDraftSnapshot = challanDraftSnapshot(currentDraft);
  const [keptNotice, setKeptNotice] = useState<{ savedAt: number; droppedItems: number; customerDropped: boolean; snapshot: string } | null>(null);
  const draftRestoreStartedRef = useRef(false);
  /** Writing starts once the restore has been decided, so an empty form never replaces a kept draft. */
  const [draftSettled, setDraftSettled] = useState(false);
  const draftSavedSnapshotRef = useRef(currentDraftSnapshot);
  const draftPendingRef = useRef<{ key: string; draft: ChallanDraft } | null>(null);
  /** Set once the challan is saved: nothing is written again after that. */
  const draftDoneRef = useRef(false);

  function flushDraft() {
    const pending = draftPendingRef.current;
    draftPendingRef.current = null;
    if (!pending || draftDoneRef.current) return;
    if (hasRealChallanInput(pending.draft)) writeFormDraft(pending.key, pending.draft, localDraftStorage());
    else clearFormDraft(pending.key, localDraftStorage());
  }

  const draftReady = !isEditing && Boolean(company) && Boolean(productsQuery.data) && Boolean(ledgersQuery.data);
  useEffect(() => {
    if (!draftReady || !draftKey || draftRestoreStartedRef.current) return;
    draftRestoreStartedRef.current = true;
    const key = draftKey;
    const kept = readFormDraft<ChallanDraft>(key, localDraftStorage());
    if (!kept) { setDraftSettled(true); return; }
    const ledgerIds = new Set((ledgersQuery.data ?? []).map((entry) => String(entry.id)));
    const productIds = new Set(products.map((entry) => String(entry.id)));
    const restored = restoreChallanDraft(kept.value, { ledgerIds, productIds });
    if (!restored) {
      clearFormDraft(key, localDraftStorage());
      setDraftSettled(true);
      return;
    }
    nextLineId.current = restored.items.length + 1;
    const next: ChallanFormState = {
      ...initialChallanForm(draftToday),
      ...restored.form,
      challanNumber: '',
      challanDate: restored.challanDate ?? draftToday,
      termsText: restored.termsText ?? termsToText(company?.terms ?? []),
      items: restored.items,
    };
    loadedFor.current = 'new';
    setForm(next);
    setPlaceChoice(restored.placeOfSupply ? { ledgerId: restored.form.ledgerId, code: restored.placeOfSupply } : null);
    /* The kept copy is left alone until the user changes something, so its time stays true. */
    const snapshot = challanDraftSnapshot(challanDraftFrom({
      form: next,
      placeOfSupply: restored.placeOfSupply,
      defaultTerms: termsToText(company?.terms ?? []),
      today: draftToday,
    }));
    draftSavedSnapshotRef.current = snapshot;
    setDraftSettled(true);
    /* Every time a kept draft fills the form, the notice shows. */
    setKeptNotice({ savedAt: kept.savedAt, droppedItems: restored.droppedItems, customerDropped: restored.customerDropped, snapshot });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the lists once, when they have all arrived
  }, [draftReady, draftKey]);

  /* A kept saved address may have been deleted since: its text stays, to be saved as a new one. */
  useEffect(() => {
    if (isEditing || !addressesQuery.data || !form.shippingSelection) return;
    const settled = settledShippingSelection(form.shippingSelection, addressesQuery.data.map((address) => address.id));
    if (settled !== form.shippingSelection) patch({ shippingSelection: settled });
  }, [isEditing, addressesQuery.data, form.shippingSelection]);

  /* Keep the form about 500 ms after the last change. A form with no real input clears the draft. */
  useEffect(() => {
    if (!draftKey || !draftSettled || draftDoneRef.current) return undefined;
    if (currentDraftSnapshot === draftSavedSnapshotRef.current) {
      draftPendingRef.current = null;
      return undefined;
    }
    draftPendingRef.current = { key: draftKey, draft: currentDraft };
    const timer = window.setTimeout(() => {
      draftSavedSnapshotRef.current = currentDraftSnapshot;
      flushDraft();
    }, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the snapshot stands for the draft
  }, [currentDraftSnapshot, draftKey, draftSettled]);

  /* Leaving within the 500 ms (Cancel, a menu tap, a refresh) must not lose the last edit. Cancel never clears the draft. */
  useEffect(() => {
    const onPageHide = () => flushDraft();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      flushDraft();
    };
  }, []);

  /* The notice goes as soon as anything in the form changes. */
  useEffect(() => {
    if (keptNotice && !keptNoticeStays(keptNotice.snapshot, currentDraftSnapshot, draftKey !== null)) setKeptNotice(null);
  }, [keptNotice, currentDraftSnapshot, draftKey]);

  function startFresh() {
    draftPendingRef.current = null;
    clearFormDraft(draftKey, localDraftStorage());
    setKeptNotice(null);
    nextLineId.current = 2;
    setPlaceChoice(null);
    setSearchedLedgers([]);
    const fresh = initialChallanForm(draftToday, termsToText(company?.terms ?? []));
    setForm(fresh);
    draftSavedSnapshotRef.current = challanDraftSnapshot(challanDraftFrom({ form: fresh, placeOfSupply: '', defaultTerms, today: draftToday }));
    setFreshStart((current) => current + 1);
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = buildChallanPayload(form, placeOfSupply);
      return isEditing ? updateDeliveryChallan(editingId as number, payload) : createDeliveryChallan(payload);
    },
    onSuccess: async (saved) => {
      /* Saved: the kept copy is done with. Only a new challan ever had one. */
      if (!isEditing) {
        draftDoneRef.current = true;
        draftPendingRef.current = null;
        clearFormDraft(draftKey, localDraftStorage());
      }
      await queryClient.invalidateQueries({ queryKey: deliveryChallanQueryKeys.all });
      // Stock moved: any product list the app holds is out of date.
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      navigate('/delivery-challans', {
        state: { success: challanSavedMessage(
          saved.challan_number,
          isEditing,
          form.items.map((line) => ({ product_id: Number(line.productId) })),
          productsQuery.data,
        ), openId: saved.id },
      });
    },
    onError: (err) => setError(getApiErrorMessage(err, 'Unable to save the delivery challan')),
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = validateChallanForm(form);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    saveMutation.mutate();
  }

  const loading = productsQuery.isLoading || ledgersQuery.isLoading || companyQuery.isLoading
    || (validEditingId && challanQuery.isLoading);
  const view = challanFormView({
    editingId,
    loading,
    challanFailed: challanQuery.isError,
    status: challan?.status,
  });
  const loadError = challanQuery.error || productsQuery.error || ledgersQuery.error || companyQuery.error;
  const heading = isEditing ? `Edit ${challan?.challan_number ?? 'delivery challan'}` : 'New delivery challan';

  return (
    <div className="page-grid">
      <section className="page-hero">
        <div>
          <p className="eyebrow">Delivery challans</p>
          <h1 className="page-title">{heading}</h1>
          <p className="section-copy">
            Goods leave stock when you save. It is not a bill: no tax is charged and nothing reaches your books until you convert it to an invoice.
          </p>
        </div>
      </section>

      <StatusToasts
        error={error || (loadError ? getApiErrorMessage(loadError, 'Unable to load the form') : '')}
        onClearError={() => setError('')}
        onClearSuccess={() => {}}
      />

      <section className="content-grid content-grid--single">
        <article className="panel stack">
          {view === 'loading' ? <LoadingState message="Loading…" /> : null}

          {view === 'load-failed' ? (
            <div className="stack">
              <p className="error-text" role="alert">
                {challanQuery.isError
                  ? 'This delivery challan could not be loaded, so it cannot be edited.'
                  : 'This delivery challan link is not valid.'}
              </p>
              <Link className="button button--ghost" to="/delivery-challans">Back to delivery challans</Link>
            </div>
          ) : null}

          {view === 'not-editable' ? (
            <div className="stack">
              <p className="error-text" role="alert">
                {challan?.status === 'invoiced'
                  ? 'An invoiced delivery challan cannot be edited.'
                  : 'A cancelled delivery challan cannot be edited.'}
              </p>
              <Link className="button button--ghost" to="/delivery-challans">Back to delivery challans</Link>
            </div>
          ) : null}

          {view === 'form' ? (
            <form key={freshStart} className="stack" onSubmit={handleSubmit}>
              {keptNotice && draftKey ? (
                <KeptDraftNotice
                  title={CHALLAN_NOTICE_TITLE}
                  savedAt={keptNotice.savedAt}
                  saveLabel={CHALLAN_SAVE_LABEL}
                  droppedItems={keptNotice.droppedItems}
                  customerDropped={keptNotice.customerDropped}
                  onStartFresh={startFresh}
                />
              ) : null}
              <div className="field-grid">
                <div className="field">
                  <label htmlFor="challan-ledger">Customer *</label>
                  <LedgerCombobox
                    id="challan-ledger"
                    ledgers={ledgers}
                    value={form.ledgerId}
                    onChange={(ledgerId, ledger) => {
                      setSearchedLedgers((current) => withLedger(current, ledger));
                      patch({ ledgerId, shippingSelection: '', newShippingLabel: '', newShippingAddress: '' });
                    }}
                    onUnpick={() => patch({ ledgerId: '' })}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="challan-number">Challan number</label>
                  <input
                    id="challan-number"
                    className="input"
                    type="text"
                    maxLength={16}
                    value={form.challanNumber}
                    onChange={(event) => patch({ challanNumber: event.target.value })}
                    placeholder="Auto (next in series)"
                  />
                  <p className="muted-text" style={{ marginBottom: 0 }}>
                    Leave blank to use the next number. Up to 16 characters.
                  </p>
                </div>
                <div className="field">
                  <label htmlFor="challan-date">Challan date *</label>
                  <input
                    id="challan-date"
                    className="input"
                    type="date"
                    value={form.challanDate}
                    onChange={(event) => patch({ challanDate: event.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="challan-purpose">Purpose</label>
                  <select
                    id="challan-purpose"
                    className="select"
                    value={form.purpose}
                    onChange={(event) => patch({ purpose: event.target.value as DeliveryChallanPurpose })}
                  >
                    {CHALLAN_PURPOSES.map((purpose) => (
                      <option key={purpose.value} value={purpose.value}>{purpose.label}</option>
                    ))}
                  </select>
                </div>
                {showChallanPlaceOfSupply(company?.gst) ? (
                  <PlaceOfSupplyField
                    id="challan-place-of-supply"
                    value={placeOfSupply}
                    onChange={(code) => setPlaceChoice({ ledgerId: form.ledgerId, code })}
                  />
                ) : null}
              </div>

              <div className="field">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <input
                    id="challan-ship-same"
                    type="checkbox"
                    checked={form.shippingSameAsBilling}
                    onChange={(event) => patch({
                      shippingSameAsBilling: event.target.checked,
                      ...(event.target.checked ? { shippingSelection: '', newShippingLabel: '', newShippingAddress: '' } : {}),
                    })}
                  />
                  <label htmlFor="challan-ship-same" style={{ marginBottom: 0, cursor: 'pointer' }}>
                    Ship to the billing address
                  </label>
                </div>

                {!form.shippingSameAsBilling ? (
                  <div className="stack" style={{ gap: '8px' }}>
                    {addresses.length > 0 ? (
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="challan-shipping-address">Saved addresses</label>
                        <select
                          id="challan-shipping-address"
                          className="select"
                          value={form.shippingSelection}
                          onChange={(event) => {
                            const value = event.target.value;
                            const found = addresses.find((address) => String(address.id) === value);
                            patch({
                              shippingSelection: value,
                              newShippingLabel: found ? found.label : '',
                              newShippingAddress: found ? found.address : '',
                            });
                          }}
                        >
                          <option value="">-- Select saved address --</option>
                          {addresses.map((address) => (
                            <option key={address.id} value={address.id}>
                              {address.label} — {address.address.slice(0, 50)}{address.address.length > 50 ? '…' : ''}
                            </option>
                          ))}
                          <option value="__new__">+ Enter new address</option>
                        </select>
                      </div>
                    ) : null}

                    {form.shippingSelection === '__new__' || addresses.length === 0 ? (
                      <>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label htmlFor="challan-new-shipping-label">Address label</label>
                          <input
                            id="challan-new-shipping-label"
                            className="input"
                            type="text"
                            value={form.newShippingLabel}
                            onChange={(event) => patch({ newShippingLabel: event.target.value })}
                            placeholder="e.g. Warehouse, Site A"
                          />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label htmlFor="challan-new-shipping-address">Shipping address</label>
                          <textarea
                            id="challan-new-shipping-address"
                            className="input"
                            rows={3}
                            value={form.newShippingAddress}
                            onChange={(event) => patch({ newShippingAddress: event.target.value })}
                            placeholder="Full shipping / delivery address"
                          />
                          <p className="muted-text" style={{ marginBottom: 0 }}>
                            This address will be saved to the ledger for future use.
                          </p>
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="stack">
                <div className="line-items__header">
                  <p className="eyebrow" style={{ margin: 0 }}>Line items</p>
                </div>
                <p className="field-hint">Serial-numbered products can&apos;t go on a delivery challan yet.</p>
                {form.items.map((line, index) => {
                  const n = index + 1;
                  const product = products.find((candidate) => String(candidate.id) === line.productId);
                  const unit = product?.unit || '';
                  const allowDecimal = Boolean(product?.allow_decimal);
                  return (
                    <div key={line.id} className="line-item">
                      <div className="field">
                        <label htmlFor={`challan-product-${n}`}>Line {n} *</label>
                        <ProductCombobox
                          id={`challan-product-${n}`}
                          products={products}
                          value={line.productId}
                          // Picked by the box (Escape, or a name typed and left), a typed price stays (#1374).
                          onChange={(productId, picked, how) => updateLine(line.id, {
                            productId,
                            unitPrice: how === 'typed' ? autoPickedPrice(line.unitPrice, picked.price) : String(picked.price),
                          })}
                          // Typed over the picked item (#1374): no item on the line, and not the old item's price.
                          onUnpick={(previous) => updateLine(line.id, {
                            productId: '',
                            unitPrice: priceAfterUnpick(line.unitPrice, previous?.price),
                          })}
                          required
                        />
                      </div>

                      <div className="field">
                        <label htmlFor={`challan-quantity-${n}`}>Qty{unit ? ` (${unit})` : ''} *</label>
                        <input
                          id={`challan-quantity-${n}`}
                          className="input"
                          type="number"
                          min={allowDecimal ? '0.001' : '1'}
                          step={allowDecimal ? '0.001' : '1'}
                          value={line.quantity}
                          onChange={(event) => updateLine(line.id, { quantity: event.target.value })}
                          required
                        />
                      </div>

                      <div className="field">
                        <label htmlFor={`challan-price-${n}`}>Rate</label>
                        <input
                          id={`challan-price-${n}`}
                          className="input"
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.unitPrice}
                          onChange={(event) => updateLine(line.id, { unitPrice: event.target.value })}
                          placeholder={product ? String(product.price) : '0.00'}
                        />
                      </div>

                      <div className="line-item__price">
                        <span className="line-item__label">Taxable value</span>
                        <div className="line-item__price-value">
                          <span>{formatCurrency(challanLineTaxable(line, product), currencyCode)}</span>
                          <span className="table-subtext">
                            {challanLineTaxText(line, product)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="button button--danger button--icon"
                        onClick={() => removeLine(line.id)}
                        disabled={form.items.length === 1}
                        title={`Remove line ${n}`}
                        aria-label={`Remove line ${n}`}
                      >
                        <Trash2 size={15} />
                      </button>

                      <div className="field field--full">
                        <label htmlFor={`challan-description-${n}`}>Description (optional)</label>
                        <textarea
                          id={`challan-description-${n}`}
                          className="input"
                          rows={1}
                          value={line.description}
                          onChange={(event) => updateLine(line.id, { description: event.target.value })}
                          placeholder="Batch code, box number, or item notes"
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="button-row">
                  <button type="button" className="button button--ghost" onClick={addLine} disabled={products.length === 0}>
                    <Plus size={14} /> Add line
                  </button>
                </div>
              </div>

              <p className="section-copy" data-testid="challan-total">
                <strong>Total value</strong>: {formatCurrency(total, currencyCode)}
              </p>

              <div className="field-grid">
                <div className="field">
                  <label htmlFor="challan-notes">Notes</label>
                  <textarea
                    id="challan-notes"
                    className="input"
                    rows={3}
                    value={form.referenceNotes}
                    onChange={(event) => patch({ referenceNotes: event.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="challan-terms">Terms &amp; conditions</label>
                  <textarea
                    id="challan-terms"
                    className="input"
                    rows={3}
                    value={form.termsText}
                    onChange={(event) => patch({ termsText: event.target.value })}
                  />
                </div>
              </div>

              <div className="button-row">
                <button type="submit" className="button button--primary" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? 'Saving…' : CHALLAN_SAVE_LABEL}
                </button>
                <Link className="button button--secondary" to="/delivery-challans">Cancel</Link>
              </div>
            </form>
          ) : null}
        </article>
      </section>
    </div>
  );
}
