import React, { useEffect, useState } from 'react';
import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2, AlertCircle, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { StoreBrandGlyph, StoreVisualFrame } from './BrandMark';
import type {
  CartEntry,
  CountryOption,
  CurrencyMeta,
  GiftCardProduct,
  PublicUser,
  StorePublic,
} from '../types';

interface StoreViewProps {
  slug: string;
  countries: CountryOption[];
  currencies: Record<string, CurrencyMeta>;
  selectedCountry: string;
  user: PublicUser | null;
  onSelectCountry: (isoCode: string) => void;
  onBackHome: () => void;
  onRequireAuth: (message: string) => void;
  onProceedCheckout: (store: StorePublic, cart: CartEntry[], minQty: number, serviceFee: number) => void;
}

export function StoreView({
  slug,
  countries,
  currencies,
  selectedCountry,
  user,
  onSelectCountry,
  onBackHome,
  onRequireAuth,
  onProceedCheckout,
}: StoreViewProps) {
  const [store, setStore] = useState<StorePublic | null>(null);
  const [products, setProducts] = useState<GiftCardProduct[]>([]);
  const [minOrderQty, setMinOrderQty] = useState(2);
  const [serviceFee, setServiceFee] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [qtyDraft, setQtyDraft] = useState<Record<number, number>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch<{
      store: StorePublic;
      products: GiftCardProduct[];
      minOrderQuantity: number;
      serviceFeeFlat: number;
    }>(`/api/public/stores/${encodeURIComponent(slug)}?country=${encodeURIComponent(selectedCountry)}`)
      .then((res) => {
        if (!active) return;
        setStore(res.store);
        setProducts(res.products);
        setMinOrderQty(res.minOrderQuantity);
        setServiceFee(res.serviceFeeFlat);
        setQtyDraft((prev) => {
          const next = { ...prev };
          for (const p of res.products) {
            if (!next[p.id]) next[p.id] = 1;
          }
          return next;
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load store.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, selectedCountry]);

  const cartEntries: CartEntry[] = products
    .filter((p) => (cart[p.id] || 0) > 0)
    .map((p) => ({ product: p, quantity: cart[p.id] }));

  const totalQty = cartEntries.reduce((s, e) => s + e.quantity, 0);
  const currency = cartEntries[0]?.product.priceCurrency || products[0]?.priceCurrency || 'NGN';
  const subtotal = cartEntries.reduce((s, e) => s + e.product.unitPrice * e.quantity, 0);
  const totalAmount = subtotal + (totalQty > 0 ? serviceFee : 0);
  const meetsMinimum = totalQty >= minOrderQty;

  function addToOrder(product: GiftCardProduct) {
    const qty = qtyDraft[product.id] || 1;
    setCart((prev) => ({ ...prev, [product.id]: (prev[product.id] || 0) + qty }));
  }

  function updateCartQty(productId: number, delta: number) {
    setCart((prev) => {
      const nextQty = (prev[productId] || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: nextQty };
    });
  }

  function handleCheckout() {
    if (!store || cartEntries.length === 0 || !meetsMinimum) return;
    if (!user) {
      onRequireAuth(`Please register or sign in before completing checkout for ${store.name}.`);
      return;
    }
    onProceedCheckout(store, cartEntries, minOrderQty, serviceFee);
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="h-6 w-32 bg-slate-200 mb-8" />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2].map((n) => (
            <div key={n} className="h-80 bg-slate-100 border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !store) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <p className="text-red-700 font-medium">{error || 'Store not found.'}</p>
        <button
          type="button"
          onClick={onBackHome}
          className="mt-6 px-5 py-2.5 bg-[#0B1220] text-white text-sm font-medium cursor-pointer"
        >
          Return to Marketplace
        </button>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] pb-20">
      {/* Authentic Gift-Card Store Header */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Gift-Card Stores</span>
          </button>

          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4">
              <div className="overflow-hidden border border-slate-200">
                <StoreVisualFrame store={store} aspectClass="aspect-[16/10]" compact />
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <StoreBrandGlyph slug={store.slug} className="w-4 h-4 text-slate-700" />
                <span>{store.category} · Digital Gift Cards</span>
              </div>
              <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
                {store.name}
              </h1>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-xl">
                {store.description}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Minimum order: {minOrderQty} cards</span>
                <span aria-hidden="true">·</span>
                <span>Instant AI receipt check</span>
                <span aria-hidden="true">·</span>
                <span>ZIP download</span>
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-500 mb-1.5">Country & Pricing Region</label>
              <select
                value={selectedCountry}
                onChange={(e) => onSelectCountry(e.target.value)}
                className="w-full border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {countries.map((c) => (
                  <option key={c.isoCode} value={c.isoCode}>
                    {c.name} ({c.currencyCode})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Main Catalogue + Order Summary */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Individual Gift Cards */}
          <div className="lg:col-span-8 min-w-0">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Available {store.name} Denominations
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                Minimum order: {minOrderQty} gift cards
              </span>
            </div>

            {products.length === 0 ? (
              <div className="bg-white border border-slate-200 p-10 text-center">
                <p className="text-sm text-slate-600">
                  No denominations are currently published for {store.name}. Administrators can add products from the Admin Dashboard.
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-6">
                {products.map((product) => {
                  const draft = qtyDraft[product.id] || 1;
                  return (
                    <article
                      key={product.id}
                      className="group bg-white border border-slate-200 hover:border-slate-900 transition-colors flex flex-col"
                    >
                      {/* Actual uploaded card image if present, otherwise store's authentic gift-card studio visual */}
                      <div className="border-b border-slate-200">
                        {product.cardImageUrl ? (
                          <div className="aspect-[16/10] bg-slate-100 flex items-center justify-center overflow-hidden p-3">
                            <img
                              src={product.cardImageUrl}
                              alt={product.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain rounded-lg"
                            />
                          </div>
                        ) : (
                          <StoreVisualFrame
                            store={store}
                            denominationLabel={product.denominationLabel}
                            aspectClass="aspect-[16/10]"
                            compact
                          />
                        )}
                      </div>

                      <div className="p-5 flex flex-col flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span>{product.denominationLabel} Face Value</span>
                          <span>{product.regionRestriction}</span>
                        </div>
                        <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
                          {product.title}
                        </h3>
                        <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(product.unitPrice, product.priceCurrency, currencies)}
                        </div>
                        {!product.isConfiguredLocalPrice && (
                          <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                            Base currency ({product.priceCurrency}). No automatic exchange rate applied.
                          </p>
                        )}
                        <p className="mt-3 text-xs text-slate-600 leading-relaxed flex-1">
                          {product.description}
                        </p>

                        <div className="mt-5 flex items-center gap-3">
                          <div className="inline-flex items-center border border-slate-300">
                            <button
                              type="button"
                              onClick={() =>
                                setQtyDraft((prev) => ({
                                  ...prev,
                                  [product.id]: Math.max(1, (prev[product.id] || 1) - 1),
                                }))
                              }
                              className="p-2.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-9 text-center font-mono text-sm tabular-nums">{draft}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setQtyDraft((prev) => ({
                                  ...prev,
                                  [product.id]: Math.min(50, (prev[product.id] || 1) + 1),
                                }))
                              }
                              className="p-2.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => addToOrder(product)}
                            className="flex-1 py-2.5 px-4 bg-[#0B1220] text-white text-xs font-semibold uppercase tracking-wider hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Add to Order
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sticky Order Summary */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-slate-200 p-6">
            <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
              <ShoppingBag className="w-4 h-4 text-slate-900" />
              <h3 className="font-display text-lg font-semibold text-slate-900">Order Summary</h3>
            </div>

            {cartEntries.length === 0 ? (
              <p className="py-8 text-sm text-slate-500 text-center">
                Select a gift card denomination and add it to your order. Minimum {minOrderQty} cards required.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 my-4">
                {cartEntries.map(({ product, quantity }) => (
                  <div key={product.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{product.title}</div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {formatCurrency(product.unitPrice, product.priceCurrency, currencies)} × {quantity}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center border border-slate-200">
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, -1)}
                          className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                          aria-label="Remove one"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-mono tabular-nums">{quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, 1)}
                          className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                          aria-label="Add one"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) => {
                            const next = { ...prev };
                            delete next[product.id];
                            return next;
                          })
                        }
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-slate-200 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Total Cards</span>
                <span className="font-mono tabular-nums">{totalQty}</span>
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
              <div className="flex justify-between text-base font-semibold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatCurrency(totalAmount, currency, currencies)}</span>
              </div>
            </div>

            {totalQty > 0 && !meetsMinimum && (
              <div className="mt-4 p-3 bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Minimum order quantity is {minOrderQty} cards. Add {minOrderQty - totalQty} more card(s) to proceed.
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={!meetsMinimum || cartEntries.length === 0}
              onClick={handleCheckout}
              className="mt-5 w-full py-3.5 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {user ? 'Proceed to Checkout' : 'Sign In & Checkout'}
            </button>

            <div className="mt-3 flex items-start gap-2 text-[11px] text-slate-500 leading-relaxed">
              <Sparkles className="w-3.5 h-3.5 text-[#9A6F2E] shrink-0 mt-0.5" />
              <span>
                Upload your transfer receipt for immediate AI verification and instant ZIP download once confirmed.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
