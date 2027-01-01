import { jsPDF } from 'jspdf';
import type { AllocatedGiftCard, CurrencyMeta } from '../types';

export function formatCurrency(
  amount: number,
  currency: string,
  metaMap?: Record<string, CurrencyMeta>
): string {
  const code = (currency || 'NGN').toUpperCase();
  const defaults: Record<string, { symbol: string; decimals: number }> = {
    NGN: { symbol: '₦', decimals: 2 },
    USD: { symbol: '$', decimals: 2 },
    GBP: { symbol: '£', decimals: 2 },
    EUR: { symbol: '€', decimals: 2 },
    CAD: { symbol: 'CA$', decimals: 2 },
    AUD: { symbol: 'A$', decimals: 2 },
    GHS: { symbol: 'GH₵', decimals: 2 },
    KES: { symbol: 'KSh', decimals: 2 },
    ZAR: { symbol: 'R', decimals: 2 },
    AED: { symbol: 'AED', decimals: 2 },
    JPY: { symbol: '¥', decimals: 0 },
  };
  const info = metaMap?.[code] || defaults[code];
  const symbol = info?.symbol || `${code} `;
  const decimals = info?.decimals ?? 2;
  return `${symbol}${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function paymentStatusLabel(status: string): { label: string; className: string } {
  switch (status) {
    case 'confirmed':
    case 'succeeded':
      return { label: 'Confirmed', className: 'text-emerald-700' };
    case 'pending_verification':
      return { label: 'Pending Verification', className: 'text-amber-700' };
    case 'pending':
      return { label: 'Awaiting Payment', className: 'text-slate-600' };
    case 'rejected':
      return { label: 'Rejected', className: 'text-red-700' };
    case 'failed':
      return { label: 'Failed', className: 'text-red-700' };
    case 'cancelled':
      return { label: 'Cancelled', className: 'text-slate-500' };
    default:
      return { label: status.replace(/_/g, ' '), className: 'text-slate-600' };
  }
}

export function deliveryStatusLabel(status: string): { label: string; className: string } {
  switch (status) {
    case 'delivered':
      return { label: 'Delivered', className: 'text-emerald-700' };
    case 'pending_fulfilment':
      return { label: 'Pending Fulfilment', className: 'text-amber-700' };
    case 'awaiting_payment':
    default:
      return { label: 'Awaiting Verification', className: 'text-slate-600' };
  }
}

export function downloadGiftCardPdf(orderRef: string, card: AllocatedGiftCard): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(11, 18, 32);
  doc.rect(0, 0, w, 92, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('KARDIVO', 44, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text('Give More. Experience More.', 44, 64);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${card.storeName} — ${card.denominationLabel} Digital Gift Card`, 44, 140);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(`Order Reference: ${orderRef}`, 44, 166);
  doc.text(`Region: ${card.regionRestriction || 'Global'}`, 44, 184);
  doc.text(`Delivered: ${formatDateTime(card.allocatedAt)}`, 44, 202);

  // Clean unwatermarked card details box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.rect(44, 232, w - 88, card.pin ? 132 : 84, 'FD');

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('GIFT CARD CODE', 60, 256);
  doc.setTextColor(15, 23, 42);
  doc.setFont('courier', 'bold');
  doc.setFontSize(15);
  doc.text(card.code || '—', 60, 282);

  if (card.pin) {
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('PIN / PASSWORD', 60, 314);
    doc.setTextColor(15, 23, 42);
    doc.setFont('courier', 'bold');
    doc.setFontSize(15);
    doc.text(card.pin, 60, 340);
  }

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    'Keep this code private. KARDIVO allocates each genuine gift card strictly once.',
    44,
    card.pin ? 396 : 348
  );

  doc.save(`KARDIVO-${orderRef}-${card.storeSlug}-${card.allocationId}.pdf`);
}
