import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Upload,
  CreditCard,
  Clock,
  AlertTriangle,
  CheckCircle2,
  FileText,
  FolderArchive,
  Sparkles,
  Landmark,
} from 'lucide-react';
import { apiFetch, downloadAuthenticatedFile } from '../lib/api';
import {
  deliveryStatusLabel,
  downloadGiftCardPdf,
  formatCurrency,
  formatDateTime,
  paymentStatusLabel,
} from '../lib/format';
import { StoreBrandGlyph } from './BrandMark';
import type {
  AiReceiptVerification,
  AllocatedGiftCard,
  CurrencyMeta,
  OrderDetail,
  SiteSettings,
} from '../types';

interface OrderDetailViewProps {
  orderRef: string;
  stripeSessionId?: string;
  settings: SiteSettings;
  currencies: Record<string, CurrencyMeta>;
  stripeConfigured: boolean;
  onBack: () => void;
}

export function OrderDetailView({
  orderRef,
  stripeSessionId,
  settings,
  currencies,
  stripeConfigured,
  onBack,
}: OrderDetailViewProps) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [collectingStage, setCollectingStage] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofNote, setProofNote] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [aiResult, setAiResult] = useState<AiReceiptVerification | null>(null);

  async function loadOrder(showCollectingTransition = false) {
    setError('');
    try {
      const res = await apiFetch<{ order: OrderDetail }>(`/api/orders/${encodeURIComponent(orderRef)}`);
      setOrder(res.order);
      if (showCollectingTransition && res.order.paymentStatus === 'confirmed' && res.order.allocatedCards.length > 0) {
        setCollectingStage(true);
        setTimeout(() => setCollectingStage(false), 1800);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load order.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      if (stripeSessionId) {
        setCollectingStage(true);
        try {
          const res = await apiFetch<{ order: OrderDetail }>(
            `/api/orders/${encodeURIComponent(orderRef)}/stripe-verify`,
            {
              method: 'POST',
              body: JSON.stringify({ sessionId: stripeSessionId }),
            }
          );
          if (!active) return;
          setOrder(res.order);
          setTimeout(() => {
            if (active) setCollectingStage(false);
          }, 1600);
        } catch (err) {
          if (!active) return;
          setCollectingStage(false);
          setError(err instanceof Error ? err.message : 'Unable to verify Stripe payment.');
          await loadOrder(false);
        } finally {
          if (active) setLoading(false);
        }
      } else {
        await loadOrder(true);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [orderRef, stripeSessionId]);

  async function handleStartStripeCheckout() {
    if (!order) return;
    setBusyAction(true);
    setError('');
    try {
      const res = await apiFetch<{ url: string }>(`/api/orders/${encodeURIComponent(order.orderRef)}/stripe-session`, {
        method: 'POST',
      });
      if (res.url) {
        window.location.href = res.url;
      } else {
        setError('Stripe did not return a checkout URL.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate Stripe checkout.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSubmitProof(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
    setBusyAction(true);
    setError('');
    setNotice('');
    setAiResult(null);
    try {
      const fd = new FormData();
      fd.append('note', proofNote);
      if (proofFile) fd.append('proof', proofFile);
      const res = await apiFetch<{ order: OrderDetail; aiVerification?: AiReceiptVerification | null }>(
        `/api/orders/${encodeURIComponent(order.orderRef)}/payment-proof`,
        {
          method: 'POST',
          body: fd,
        }
      );
      setOrder(res.order);
      setProofFile(null);
      setProofNote('');
      if (res.aiVerification) {
        setAiResult(res.aiVerification);
      }
      if (res.order.paymentStatus === 'confirmed') {
        setCollectingStage(true);
        setTimeout(() => setCollectingStage(false), 1600);
        setNotice('Payment verified immediately by AI. Your gift cards are ready for instant ZIP download below.');
      } else if (res.aiVerification && res.aiVerification.available && !res.aiVerification.verified) {
        setNotice('Receipt uploaded. AI could not auto-confirm it yet — review the screening details below or upload a clearer receipt.');
      } else if (res.aiVerification && !res.aiVerification.available) {
        setNotice('Receipt uploaded. Instant AI receipt verification requires GEMINI_API_KEY on the server.');
      } else {
        setNotice('Payment confirmation submitted and awaiting verification.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment proof.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDownloadZip() {
    if (!order) return;
    setDownloadingZip(true);
    setError('');
    try {
      const safeRef = order.orderRef.replace(/[^a-zA-Z0-9_-]/g, '_');
      await downloadAuthenticatedFile(
        `/api/orders/${encodeURIComponent(order.orderRef)}/download-zip`,
        `KARDIVO-${safeRef}-cards.zip`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download ZIP archive.');
    } finally {
      setDownloadingZip(false);
    }
  }

  async function handleCancelOrder() {
    if (!order) return;
    setBusyAction(true);
    setError('');
    try {
      const res = await apiFetch<{ order: OrderDetail }>(`/api/orders/${encodeURIComponent(order.orderRef)}/cancel`, {
        method: 'POST',
      });
      setOrder(res.order);
      setNotice('Order cancelled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setBusyAction(false);
    }
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      setCopiedKey('');
    }
  }

  if (loading || collectingStage) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 bg-white">
        <div className="h-12 w-12 rounded-full border-2 border-slate-200 border-t-[#0B1220] kardivo-spinner" />
        <p className="mt-6 font-display text-2xl font-semibold text-slate-900 text-center">
          Collecting your gift card...
        </p>
        <p className="mt-2 text-sm text-slate-500 text-center max-w-sm">
          Verifying payment status and preparing your securely allocated card details.
        </p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <p className="text-red-700 font-medium">{error || 'Order not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 px-5 py-2.5 bg-[#0B1220] text-white text-sm font-medium cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  const payMeta = paymentStatusLabel(order.paymentStatus);
  const delMeta = deliveryStatusLabel(order.deliveryStatus);

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 mb-5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Orders</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <div className="text-xs font-mono text-slate-500">{order.orderRef}</div>
              <h1 className="mt-1 font-display text-3xl font-semibold text-slate-900">
                {order.store?.name || 'Gift Card'} Order
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                <span>Placed {formatDateTime(order.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${payMeta.className}`}>Payment: {payMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${delMeta.className}`}>Delivery: {delMeta.label}</span>
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-xs text-slate-500">Order Total</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(order.totalAmount, order.currency, currencies)}
              </div>
            </div>
          </div>
        </div>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}
        {notice && <div className="p-4 bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{notice}</div>}

        {aiResult && (
          <div
            className={`p-5 border text-sm space-y-2 ${
              aiResult.verified
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {aiResult.verified
                  ? 'AI Receipt Verification — Confirmed Immediately'
                  : 'AI Receipt Screening — Held for Review'}
              </span>
            </div>
            <p className="text-xs leading-relaxed">{aiResult.summary}</p>
            {(aiResult.detectedAccountNumber || aiResult.detectedAmount !== null || aiResult.detectedBank) && (
              <div className="pt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs font-mono">
                {aiResult.detectedBank && <span>Bank: {aiResult.detectedBank}</span>}
                {aiResult.detectedAccountNumber && <span>Account: {aiResult.detectedAccountNumber}</span>}
                {aiResult.detectedAmount !== null && <span>Amount: {aiResult.detectedAmount}</span>}
                <span>Status: {aiResult.transactionStatus}</span>
              </div>
            )}
            {!aiResult.verified && aiResult.reasons.length > 0 && (
              <ul className="list-disc pl-5 text-xs space-y-1 pt-1">
                {aiResult.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* STAGE 1: Unpaid / Rejected Payment Instructions */}
        {(order.paymentStatus === 'pending' || order.paymentStatus === 'rejected' || order.paymentStatus === 'failed') && (
          <div className="bg-white border border-slate-200 p-6 sm:p-8 space-y-6">
            {order.paymentMethod === 'stripe' ? (
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">Complete Card Payment</h2>
                <p className="mt-2 text-sm text-slate-600">
                  {stripeConfigured
                    ? 'Click below to complete your payment through Stripe Checkout. Your gift card will be allocated automatically once payment is verified server-side.'
                    : 'Stripe credentials are not configured on the server yet. Please contact the administrator or place a manual transfer order.'}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={!stripeConfigured || busyAction}
                    onClick={handleStartStripeCheckout}
                    className="px-6 py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{busyAction ? 'Redirecting...' : 'Pay with Stripe'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleCancelOrder}
                    className="px-5 py-3 border border-slate-300 text-slate-700 text-sm hover:border-slate-900 cursor-pointer"
                  >
                    Cancel Order
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Transfer to {settings.bankName || 'Moniepoint'}
                </h2>

                {/* Clean Moniepoint Transfer Details — strictly NO account name field or missing-name note */}
                <div className="mt-4 bg-slate-900 text-white p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Bank</div>
                      <div className="mt-1 flex items-center gap-2 font-display text-xl font-semibold">
                        <Landmark className="w-5 h-5 text-amber-400" />
                        <span>{settings.bankName || 'Moniepoint'}</span>
                      </div>
                    </div>
                    <div className="sm:text-right">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Exact Amount</div>
                      <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                        {formatCurrency(order.totalAmount, order.currency, currencies)}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-700 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Account Number</div>
                      <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tracking-wide sm:tracking-wider text-white tabular-nums select-all break-all">
                        {settings.bankAccountNumber || '5326431795'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('acct', settings.bankAccountNumber || '5326431795')}
                      className="px-4 py-2.5 bg-white text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedKey === 'acct' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Account Number</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="pt-3 border-t border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span>
                      Transfer Narration / Reference:{' '}
                      <strong className="font-mono text-white">{order.orderRef}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText('ref', order.orderRef)}
                      className="underline text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      {copiedKey === 'ref' ? 'Copied!' : 'Copy Reference'}
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSubmitProof} className="mt-6 pt-6 border-t border-slate-200 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Upload Payment Receipt for Instant AI Confirmation (PNG, JPG, WebP, or PDF — max 10 MB)
                    </label>
                    <label className="flex items-center gap-3 border border-dashed border-slate-300 hover:border-slate-900 p-4 cursor-pointer bg-slate-50">
                      <Upload className="w-5 h-5 text-slate-500 shrink-0" />
                      <span className="text-sm text-slate-700 truncate">
                        {proofFile ? proofFile.name : 'Choose transfer receipt screenshot or PDF...'}
                      </span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.pdf"
                        className="sr-only"
                        onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Transfer Reference / Note (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={proofNote}
                      onChange={(e) => setProofNote(e.target.value)}
                      className="w-full border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                      placeholder="Optional transaction reference or note"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={busyAction || !proofFile}
                      className="px-6 py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{busyAction ? 'AI Verifying Receipt...' : 'Upload Receipt & Verify Immediately'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleCancelOrder}
                      className="px-5 py-3 border border-slate-300 text-slate-700 text-sm hover:border-slate-900 cursor-pointer"
                    >
                      Cancel Order
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Our AI checks receipt authenticity, bank account ({settings.bankAccountNumber || '5326431795'}), exact amount, and successful transfer status. Verified receipts confirm immediately and unlock instant ZIP download.
                  </p>
                </form>
              </div>
            )}
          </div>
        )}

        {/* STAGE 2: Pending Verification */}
        {order.paymentStatus === 'pending_verification' && (
          <div className="bg-amber-50 border border-amber-200 p-6 flex items-start gap-4">
            <Clock className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-lg font-semibold text-amber-950">Payment Pending Verification</h2>
              <p className="mt-1 text-sm text-amber-900 leading-relaxed">
                We have received your payment confirmation. An administrator is reviewing your submission. Gift cards will be allocated and displayed here immediately once payment is genuinely verified.
              </p>
              <button
                type="button"
                onClick={() => void loadOrder(true)}
                className="mt-4 px-4 py-2 bg-white border border-amber-300 text-xs font-medium text-amber-950 hover:bg-amber-100 cursor-pointer"
              >
                Refresh Status
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: Confirmed but Pending Fulfilment (Honest Shortage State — zero fake codes!) */}
        {order.paymentStatus === 'confirmed' && order.deliveryStatus === 'pending_fulfilment' && (
          <div className="bg-amber-50 border border-amber-200 p-6 flex items-start gap-4">
            <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-lg font-semibold text-amber-950">
                Payment Confirmed — Pending Fulfilment
              </h2>
              <p className="mt-1 text-sm text-amber-900 leading-relaxed">
                Your payment has been verified ({order.delivery?.deliveredCount || 0} of {order.delivery?.expectedCount || order.totalQuantity} card(s) allocated). Matching inventory is currently awaiting upload by the administrator. No placeholder code will ever be shown — the administrator has been alerted to fulfil your order promptly.
              </p>
              <button
                type="button"
                onClick={() => void loadOrder(true)}
                className="mt-4 px-4 py-2 bg-white border border-amber-300 text-xs font-medium text-amber-950 hover:bg-amber-100 cursor-pointer"
              >
                Check Fulfilment Status
              </button>
            </div>
          </div>
        )}

        {/* STAGE 4: DELIVERED GIFT CARDS (Clean, Unwatermarked Actual Card Images + Code + Optional PIN) */}
        {order.paymentStatus === 'confirmed' && order.allocatedCards.length > 0 && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="w-5 h-5" />
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Your Delivered Gift Card{order.allocatedCards.length > 1 ? 's' : ''}
                </h2>
              </div>
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleDownloadZip()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0B1220] text-white text-xs font-semibold uppercase tracking-wider hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <FolderArchive className="w-4 h-4" />
                <span>{downloadingZip ? 'Preparing ZIP...' : 'Download All Cards (ZIP)'}</span>
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {order.allocatedCards.map((card: AllocatedGiftCard, index) => (
                <article key={card.allocationId} className="bg-white border border-slate-200 overflow-hidden flex flex-col">
                  {/* Clean card visual — ZERO watermark or writing overlaid! */}
                  <div className="aspect-[16/10] bg-slate-100 border-b border-slate-200 flex items-center justify-center overflow-hidden">
                    {card.isUploadedImage && card.cardFileUrl ? (
                      <img
                        src={card.cardFileUrl}
                        alt={`${card.storeName} ${card.denominationLabel} gift card`}
                        className="w-full h-full object-contain bg-white"
                      />
                    ) : card.displayImageUrl ? (
                      <img
                        src={card.displayImageUrl}
                        alt={`${card.storeName} ${card.denominationLabel} gift card`}
                        className="w-full h-full object-contain bg-white"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#0B1220] text-white p-6 flex flex-col justify-between">
                        <StoreBrandGlyph slug={card.storeSlug} className="w-8 h-8 text-white" />
                        <div className="flex items-end justify-between">
                          <span className="font-display text-xl font-semibold">{card.storeName}</span>
                          <span className="font-mono text-2xl tabular-nums">{card.denominationLabel}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Clean details underneath the card image */}
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>
                        Card {index + 1} · {card.storeName} ({card.denominationLabel})
                      </span>
                      <span>{card.regionRestriction}</span>
                    </div>

                    {/* Code field */}
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                        Gift Card Code
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 bg-slate-50 border border-slate-300 px-3 py-2.5 font-mono text-sm font-semibold text-slate-900 select-all break-all">
                          {card.code}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyText(`code-${card.allocationId}`, card.code)}
                          className="shrink-0 px-3.5 py-2.5 border border-slate-300 text-xs font-medium text-slate-900 hover:border-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedKey === `code-${card.allocationId}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Separate PIN / Password field if provided */}
                    {card.pin && (
                      <div>
                        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                          PIN / Password
                        </div>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 bg-slate-50 border border-slate-300 px-3 py-2.5 font-mono text-sm font-semibold text-slate-900 select-all break-all">
                            {card.pin}
                          </code>
                          <button
                            type="button"
                            onClick={() => void copyText(`pin-${card.allocationId}`, card.pin)}
                            className="shrink-0 px-3.5 py-2.5 border border-slate-300 text-xs font-medium text-slate-900 hover:border-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedKey === `pin-${card.allocationId}` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Download Actions */}
                    <div className="pt-2 flex flex-wrap gap-2">
                      {card.hasUploadedFile && card.cardFileUrl && (
                        <a
                          href={`${card.cardFileUrl}?download=1`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B1220] text-white text-xs font-medium hover:bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{card.isUploadedPdf ? 'Download PDF Card' : 'Download Original Card'}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadGiftCardPdf(order.orderRef, card)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 text-slate-900 text-xs font-medium hover:border-slate-900 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Download Receipt PDF</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Order Items & Submitted Proofs Summary */}
        <section className="grid md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-4">Order Items</h3>
            <div className="divide-y divide-slate-200 text-sm">
              {order.items.map((item) => (
                <div key={item.id} className="py-2.5 flex justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      Qty {item.quantity} × {formatCurrency(item.unitPrice, item.currency, currencies)}
                    </div>
                  </div>
                  <div className="font-mono text-slate-900 tabular-nums">
                    {formatCurrency(item.lineTotal, item.currency, currencies)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-4">Payment Records & Proofs</h3>
            {order.proofs.length === 0 && order.payments.length === 0 ? (
              <p className="text-sm text-slate-500">No payment submissions recorded yet.</p>
            ) : (
              <div className="space-y-3 text-sm">
                {order.proofs.map((proof) => (
                  <div key={proof.id} className="p-3 bg-slate-50 border border-slate-200">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span className="font-medium capitalize">{proof.reviewStatus}</span>
                      <span>{formatDateTime(proof.createdAt)}</span>
                    </div>
                    {proof.customerNote && <p className="mt-1 text-xs text-slate-700">{proof.customerNote}</p>}
                    {proof.reviewNote && (
                      <p className="mt-1 text-xs text-slate-900 font-medium">Admin note: {proof.reviewNote}</p>
                    )}
                    {proof.fileUrl && (
                      <a
                        href={proof.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block text-xs text-slate-900 underline"
                      >
                        View Uploaded Proof ({proof.originalName})
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
