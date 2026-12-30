import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, ShieldCheck, ShoppingBag } from 'lucide-react';
import { CartLine } from '../components/cart/CartLine';
import { useCart } from '../hooks/useCart';
import { useFreshCart } from '../hooks/useFreshCart';
import { useLanguage } from '../hooks/useLanguage';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { apiClient } from '../services/apiClient';
import { formatCurrency } from '../utils/formatters';
import { useStoreConfig } from '../hooks/useStoreConfig';

function createIdempotencyKey() {
  return globalThis.crypto?.randomUUID?.() || `arz-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function CheckoutPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { storeConfig } = useStoreConfig();
  const { items, subtotal, clearCart } = useCart();
  const { lines, loading, blocked, refresh } = useFreshCart();
  const navigate = useNavigate();
  const idempotencyKey = useRef('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState({ shippingCity: '', shippingArea: '' });
  const [shippingAreas, setShippingAreas] = useState([]);
  const [shippingAreasError, setShippingAreasError] = useState('');
  const [shippingQuote, setShippingQuote] = useState({ fee: null, loading: false, error: '' });

  useDocumentMeta({ title: t('checkout.title'), description: t('checkout.subtitle') });
  if (!idempotencyKey.current) idempotencyKey.current = createIdempotencyKey();

  useEffect(() => {
    const controller = new AbortController();
    apiClient.get('/shipping/options', { signal: controller.signal })
      .then((response) => {
        setShippingAreas(response.data.shipping.areas || []);
        setShippingAreasError('');
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setShippingAreas([]);
          setShippingAreasError(error.message);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (deliveryLocation.shippingCity.trim().length < 2) {
      setShippingQuote({ fee: null, loading: false, error: '' });
      return undefined;
    }
    setShippingQuote((current) => ({ ...current, loading: true, error: '' }));
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiClient.post('/shipping/quote', {
        ...deliveryLocation,
        subtotal,
      }, { signal: controller.signal })
        .then((response) => setShippingQuote({
          fee: Number(response.data.quote.shippingFee),
          loading: false,
          error: '',
        }))
        .catch((error) => {
          if (!controller.signal.aborted) {
            setShippingQuote({ fee: null, loading: false, error: error.message });
          }
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [deliveryLocation, subtotal]);

  async function submitOrder(event) {
    event.preventDefault();
    setSubmitError('');
    if (loading || blocked || items.length === 0) {
      setSubmitError(t('checkout.resolveCartFirst'));
      return;
    }

    const formData = new FormData(event.currentTarget);
    const payload = {
      customerName: String(formData.get('customerName') || '').trim(),
      customerPhone: String(formData.get('customerPhone') || '').trim(),
      customerEmail: String(formData.get('customerEmail') || '').trim() || null,
      shippingCity: String(formData.get('shippingCity') || '').trim(),
      shippingArea: String(formData.get('shippingArea') || '').trim() || null,
      shippingAddress: String(formData.get('shippingAddress') || '').trim(),
      customerNote: String(formData.get('customerNote') || '').trim() || null,
      paymentMethod: 'cod',
      items: items.map((item) => ({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        ...(item.iphoneModelId ? { iphoneModelId: item.iphoneModelId } : {}),
        quantity: item.quantity,
      })),
    };

    setSubmitting(true);
    try {
      const response = await apiClient.post('/orders', payload, {
        headers: { 'Idempotency-Key': idempotencyKey.current },
      });
      const order = response?.data?.order;
      if (!order?.orderNumber) {
        throw new Error(t('checkout.invalidOrderResponse'));
      }

      const confirmation = {
        orderNumber: order.orderNumber,
        total: order.total,
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        currency: order.currency,
        paymentMethodLabel: order.paymentMethodLabel,
        items: order.items.map((item) => ({
          productName: item.productName,
          variantName: item.variantName,
          color: item.selectedOptions?.color || null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
        })),
      };
      clearCart();
      navigate(`/order-confirmation/${encodeURIComponent(order.orderNumber)}`, {
        replace: true,
        state: { confirmation },
      });
    } catch (error) {
      setSubmitError(error.message);
      if (error?.code === 'INSUFFICIENT_STOCK' || error?.code === 'PRODUCT_UNAVAILABLE' || error?.code === 'VARIANT_UNAVAILABLE') {
        refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (items.length === 0) {
    return (
      <section className="store-container py-14 text-center sm:py-20">
        <div className="mx-auto grid h-16 w-16 place-items-center border border-border text-bronze"><ShoppingBag size={24} strokeWidth={1.4} /></div>
        <h1 className="mt-6 font-display text-4xl font-medium">{t('checkout.emptyTitle')}</h1>
        <p className="mt-3 text-sm text-ink-muted">{t('checkout.emptyBody')}</p>
        <Link to="/shop" className="store-button-primary mt-7">{t('shop.title')}<ArrowRight size={15} /></Link>
      </section>
    );
  }

  return (
    <section className="store-container pb-20 pt-10 sm:pt-14">
      <Link to="/cart" className="mb-6 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.12em] text-ink-muted transition hover:text-cedar">
        <ArrowLeft size={14} />{t('checkout.editCart')}
      </Link>
      <header className="mb-9 border-b border-border pb-7">
        <p className="store-eyebrow">{t('brand.name')}</p>
        <h1 className="mt-3 font-display text-4xl font-medium sm:text-5xl">{t('checkout.title')}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">{t('checkout.subtitle')}</p>
      </header>
      <div className="grid items-start gap-9 lg:grid-cols-[minmax(0,1fr)_380px]">
        <form onSubmit={submitOrder} className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-xs sm:p-8">
          <div className="mb-7 border-b border-border pb-5">
            <p className="store-eyebrow">{t('checkout.stepLabel')}</p>
            <h2 className="mt-2 font-display text-2xl font-medium">{t('checkout.deliveryDetails')}</h2>
          </div>
          <div className="space-y-5">
            <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.12em]">
              <span>{t('checkout.name')}</span>
              <input name="customerName" autoComplete="name" minLength="2" maxLength="180" required className="store-field normal-case tracking-normal" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.12em]">
                <span>{t('checkout.phone')}</span>
                <input name="customerPhone" type="tel" autoComplete="tel" minLength="7" maxLength="40" required className="store-field normal-case tracking-normal" />
              </label>
              <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.12em]">
                <span>{t('checkout.email')}</span>
                <input name="customerEmail" type="email" autoComplete="email" maxLength="190" className="store-field normal-case tracking-normal" />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.12em]">
                <span>{t('checkout.city')}</span>
                <input name="shippingCity" autoComplete="address-level2" minLength="2" maxLength="120" required value={deliveryLocation.shippingCity} onChange={(event) => setDeliveryLocation((current) => ({ ...current, shippingCity: event.target.value }))} className="store-field normal-case tracking-normal" />
              </label>
              <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.12em]">
                <span>{t('checkout.area')}</span>
                <input name="shippingArea" list="shipping-area-options" autoComplete="address-level3" maxLength="160" value={deliveryLocation.shippingArea} onChange={(event) => setDeliveryLocation((current) => ({ ...current, shippingArea: event.target.value }))} className="store-field normal-case tracking-normal" />
                <datalist id="shipping-area-options">
                  {shippingAreas.map((area) => <option key={area.id} value={area.areaName}>{area.cityName}</option>)}
                </datalist>
              </label>
            </div>
            <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.12em]">
              <span>{t('checkout.address')}</span>
              <textarea name="shippingAddress" autoComplete="street-address" minLength="5" maxLength="500" required rows="3" className="store-field min-h-24 resize-y normal-case tracking-normal" />
            </label>
            <label className="block space-y-2 text-[10px] font-semibold uppercase tracking-[.12em]">
              <span>{t('checkout.note')}</span>
              <textarea name="customerNote" maxLength="2000" rows="2" className="store-field min-h-20 resize-y normal-case tracking-normal" />
            </label>
            <div className="rounded-[var(--radius-control)] border border-border bg-canvas p-4">
              <p className="text-sm font-medium">{t('checkout.cashOnDelivery')}</p>
              <p className="mt-1 text-xs text-ink-muted">{t('checkout.paymentNote')}</p>
            </div>
            {submitError && <p className="rounded-[var(--radius-control)] border border-clay/30 bg-clay/5 p-3 text-sm text-clay" role="alert">{submitError}</p>}
            <button type="submit" disabled={loading || blocked || submitting || shippingQuote.loading || shippingQuote.fee === null || Boolean(shippingQuote.error)} className="store-button-primary w-full disabled:cursor-not-allowed disabled:opacity-50">
              {submitting ? t('checkout.placingOrder') : t('checkout.placeOrder')}<ArrowRight size={15} />
            </button>
            <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-bronze" />{t('cart.serverValidation')}</p>
          </div>
        </form>

        <aside className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-xs sm:p-6 lg:sticky lg:top-40">
          <p className="store-eyebrow">{t('cart.summary')}</p>
          <h2 className="mb-2 mt-2 font-display text-2xl font-medium">{t('cart.summaryTitle')}</h2>
          <div className="max-h-[45vh] overflow-y-auto pe-1">
            {items.map((item) => <CartLine key={item.key} item={item} line={lines[item.key]} loading={loading} readOnly />)}
          </div>
          <div className="flex justify-between border-t border-border pt-4 text-sm">
            <span className="text-ink-muted">{t('cart.estimatedSubtotal')}</span>
            <span className="font-semibold">{formatCurrency(subtotal, storeConfig.currency, language)}</span>
          </div>
          <div className="mt-3 flex justify-between text-sm">
            <span className="text-ink-muted">{t('checkout.shippingFee')}</span>
            <span className="font-semibold">
              {shippingQuote.loading
                ? t('checkout.calculatingShipping')
                : shippingQuote.fee === null
                  ? t('checkout.enterCityForShipping')
                  : formatCurrency(shippingQuote.fee, storeConfig.currency, language)}
            </span>
          </div>
          {shippingQuote.error && <p className="mt-2 text-xs text-clay" role="alert">{shippingQuote.error}</p>}
          {shippingAreasError && <p className="mt-2 text-xs text-clay" role="alert">{shippingAreasError}</p>}
          {shippingQuote.fee !== null && (
            <div className="mt-3 flex justify-between border-t border-border pt-3 text-sm font-semibold">
              <span>{t('checkout.estimatedTotal')}</span>
              <span>{formatCurrency(subtotal + shippingQuote.fee, storeConfig.currency, language)}</span>
            </div>
          )}
          <p className="mt-3 text-[10px] leading-5 text-ink-muted">{t('checkout.shippingCalculatedNote')}</p>
        </aside>
      </div>
    </section>
  );
}
