import React, { useState } from 'react';
import { ArrowLeft, CreditCard, Landmark, Lock, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency } from '../lib/format';
import type {
  CartEntry,
  CountryOption,
  CurrencyMeta,
  OrderDetail,
  PublicUser,
  SiteSettings,
  StorePublic,
} from '../types';

interface CheckoutViewProps {
  store: StorePublic;
  cart: CartEntry[];
  serviceFee: number;
  countries: CountryOption[];
  currencies: Record<string, CurrencyMeta>;
  selectedCountry: string;
  user: PublicUser;
  settings: SiteSettings;
  stripeConfigured: boolean;
  onBack: () => void;
  onOrderCreated: (order: OrderDetail) => void;
}

export function CheckoutView({
  store,
  cart,
  serviceFee,
  countries,
  currencies,
  selectedCountry,
  user,
  settings,
  stripeConfigured,
  onBack,
  onOrderCreated,
}: CheckoutViewProps) {
  const defaultMethod: 'stripe' | 'manual_transfer' =
    stripeConfigured && settings.stripeEnabled ? 'stripe' : 'manual_transfer';
  const [paymentMethod, setPaymentMethod] = useState<'stripe' | 'manual_transfer'>(defaultMethod);
  const [countryCode, setCountryCode] = useState(selectedCountry || user.countryCode || countries[0]?.isoCode || 'US');
  const [customerNote, setCustomerNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const currency = cart[0]?.product.priceCurrency || settings.baseCurrency;
  const totalQty = cart.reduce((s, e) => s + e.quantity, 0);
  const subtotal = cart.reduce((s, e) => s + e.product.unitPrice * e.quantity, 0);
  const total = subtotal + serviceFee;

  const selectedCountryObj = countries.find((c) => c.isoCode === countryCode);

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ order: OrderDetail }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          storeId: store.id,
          countryCode,
          paymentMethod,
          customerNote,
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        }),
      });
      onOrderCreated(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to {store.name}</span>
        </button>

        <h1 className="font-display text-3xl font-semibold text-slate-900 mb-8">Checkout & Review Order</h1>

        <form onSubmit={handleSubmitOrder} className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 min-w-0 space-y-6">
            {/* Customer & Delivery Details */}
            <div className="bg-white border border-slate-200 p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">Customer & Delivery Information</h2>
              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Full Name</div>
                  <div className="mt-0.5 font-medium text-slate-900">{user.fullName}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Delivery Email</div>
                  <div className="mt-0.5 font-medium text-slate-900 break-all">{user.email}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Phone</div>
                  <div className="mt-0.5 text-slate-800">{user.phone || '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">City / State</div>
                  <div className="mt-0.5 text-slate-800">
                    {[user.city, user.stateRegion].filter(Boolean).join(', ') || '—'}
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-5 border-t border-slate-200">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Billing / Purchasing Country (Nigeria excluded)
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                >
                  {countries.map((c) => (
                    <option key={c.isoCode} value={c.isoCode}>
                      {c.name} ({c.currencyCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Payment Method */}
            <div className="bg-white border border-slate-200 p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">Select Payment Method</h2>
              <div className="space-y-3">
                <label
                  className={`flex items-start gap-3 p-4 border cursor-pointer transition-colors ${
                    paymentMethod === 'stripe'
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-slate-200 hover:border-slate-400'
                  } ${!stripeConfigured || !settings.stripeEnabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'stripe'}
                    disabled={!stripeConfigured || !settings.stripeEnabled}
                    onChange={() => setPaymentMethod('stripe')}
                    className="mt-1"
                  />
                  <CreditCard className="w-5 h-5 text-slate-700 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      International Card Payment (Stripe)
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {stripeConfigured && settings.stripeEnabled
                        ? 'Securely redirected to Stripe Checkout. Verified server-side before releasing any gift card.'
                        : 'Not yet configured on this server. Set STRIPE_SECRET_KEY in environment variables to enable live card processing.'}
                    </p>
                  </div>
                </label>

                {settings.manualTransferEnabled && (
                  <label
                    className={`flex items-start gap-3 p-4 border cursor-pointer transition-colors ${
                      paymentMethod === 'manual_transfer'
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'manual_transfer'}
                      onChange={() => setPaymentMethod('manual_transfer')}
                      className="mt-1"
                    />
                    <Landmark className="w-5 h-5 text-slate-700 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">
                        Bank Transfer
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Click “Place Order &amp; Continue to Payment” to view the transfer account details, then upload your receipt for immediate AI verification and instant ZIP download.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              <div className="mt-5">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Order Note (optional)</label>
                <textarea
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  className="w-full border border-slate-300 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  placeholder="Any delivery or reference note for the administrator"
                />
              </div>
            </div>
          </div>

          {/* Right Column Summary */}
          <aside className="lg:col-span-5 bg-white border border-slate-200 p-6 lg:sticky lg:top-24">
            <h2 className="font-display text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
              {store.name} Order
            </h2>

            <div className="divide-y divide-slate-200 my-4">
              {cart.map(({ product, quantity }) => (
                <div key={product.id} className="py-3 flex justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{product.title}</div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {product.denominationLabel} × {quantity}
                    </div>
                  </div>
                  <div className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                    {formatCurrency(product.unitPrice * quantity, currency, currencies)}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Purchasing Country</span>
                <span>{selectedCountryObj?.name || countryCode}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Charge Currency</span>
                <span className="font-mono">{currency}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Quantity</span>
                <span className="font-mono tabular-nums">{totalQty} cards</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(subtotal, currency, currencies)}</span>
              </div>
              {serviceFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Service Fee</span>
                  <span className="font-mono tabular-nums">{formatCurrency(serviceFee, currency, currencies)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-semibold text-slate-900 pt-3 border-t border-slate-200">
                <span>Final Amount</span>
                <span className="font-mono tabular-nums">{formatCurrency(total, currency, currencies)}</span>
              </div>
            </div>

            <div className="mt-4 p-3 bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
              <span>
                Totals are recalculated and verified server-side. No unverified exchange rates are applied.
              </span>
            </div>

            {error && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-6 w-full py-3.5 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{busy ? 'Creating Order...' : 'Place Order & Continue to Payment'}</span>
            </button>
          </aside>
        </form>
      </div>
    </div>
  );
}
