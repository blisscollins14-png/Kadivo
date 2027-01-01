import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  KeyRound,
  Store,
  Tag,
  Users,
  CreditCard,
  Settings,
  MessageSquare,
  FileSearch,
  LogOut,
  Eye,
  Upload,
  Plus,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  deliveryStatusLabel,
  formatCurrency,
  formatDateTime,
  paymentStatusLabel,
} from '../lib/format';
import type {
  AuditLogRow,
  CountryOption,
  CurrencyMeta,
  GiftCardProduct,
  InventoryItemAdmin,
  OrderDetail,
  PaymentRecord,
  PublicUser,
  SiteSettings,
  StorePublic,
  SupportTicket,
} from '../types';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'inventory'
  | 'stores'
  | 'products'
  | 'customers'
  | 'payments'
  | 'settings'
  | 'support'
  | 'audit';

interface AdminDashboardProps {
  user: PublicUser;
  currencies: Record<string, CurrencyMeta>;
  onSettingsUpdated: () => void;
  onLogout: () => void;
}

export function AdminDashboard({
  user,
  currencies,
  onSettingsUpdated,
  onLogout,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [dashboard, setDashboard] = useState<{
    stats: {
      customers: number;
      activeStores: number;
      totalProducts: number;
      inventory: { available: number; sold: number; disabled: number };
      orders: { pendingVerification: number; pendingFulfilment: number; delivered: number };
      openTickets: number;
      unreadNotifications: number;
      revenueByCurrency: Array<{ currency: string; total: number; order_count: number }>;
    };
    security: {
      vaultEncryptionConfigured: boolean;
      stripeConfigured: boolean;
      stripeWebhookConfigured: boolean;
      aiConfigured: boolean;
      emailStatus: { configured: boolean; provider: string };
    };
  } | null>(null);

  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  const [stores, setStores] = useState<StorePublic[]>([]);
  const [products, setProducts] = useState<GiftCardProduct[]>([]);
  const [inventory, setInventory] = useState<InventoryItemAdmin[]>([]);
  const [customers, setCustomers] = useState<PublicUser[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [revealedItem, setRevealedItem] = useState<{ id: number; code: string; pin: string } | null>(null);

  // Forms
  const [newStore, setNewStore] = useState({ name: '', tagline: '', description: '', category: 'Digital Gaming' });
  const [newProduct, setNewProduct] = useState({
    storeId: 0,
    title: '',
    denominationLabel: '$10',
    denominationValue: 10,
    unitPrice: 5000,
    priceCurrency: 'NGN',
    regionRestriction: 'Global',
    description: '',
  });
  const [invForm, setInvForm] = useState({
    productId: 0,
    code: '',
    pin: '',
    regionRestriction: 'Global',
    notes: '',
  });
  const [invFile, setInvFile] = useState<File | null>(null);
  const [bulkForm, setBulkForm] = useState({ productId: 0, regionRestriction: 'Global', lines: '' });
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  async function loadTabData(target: AdminTab = tab) {
    try {
      if (target === 'overview') {
        const d = await apiFetch<NonNullable<typeof dashboard>>('/api/admin/dashboard');
        setDashboard(d);
      } else if (target === 'orders') {
        const res = await apiFetch<{ orders: OrderDetail[] }>(
          `/api/admin/orders?q=${encodeURIComponent(orderSearch)}&status=${encodeURIComponent(orderFilter)}`
        );
        setOrders(res.orders);
      } else if (target === 'stores') {
        const res = await apiFetch<{ stores: StorePublic[] }>('/api/admin/stores');
        setStores(res.stores);
      } else if (target === 'products') {
        const [st, pr] = await Promise.all([
          apiFetch<{ stores: StorePublic[] }>('/api/admin/stores'),
          apiFetch<{ products: GiftCardProduct[] }>('/api/admin/products'),
        ]);
        setStores(st.stores);
        setProducts(pr.products);
        if (!newProduct.storeId && st.stores[0]) {
          setNewProduct((p) => ({ ...p, storeId: st.stores[0].id }));
        }
      } else if (target === 'inventory') {
        const [pr, inv] = await Promise.all([
          apiFetch<{ products: GiftCardProduct[] }>('/api/admin/products'),
          apiFetch<{ inventory: InventoryItemAdmin[] }>('/api/admin/inventory'),
        ]);
        setProducts(pr.products);
        setInventory(inv.inventory);
        if (!invForm.productId && pr.products[0]) {
          setInvForm((f) => ({ ...f, productId: pr.products[0].id }));
          setBulkForm((f) => ({ ...f, productId: pr.products[0].id }));
        }
      } else if (target === 'customers') {
        const res = await apiFetch<{ customers: PublicUser[] }>('/api/admin/customers');
        setCustomers(res.customers);
      } else if (target === 'payments') {
        const res = await apiFetch<{ payments: PaymentRecord[] }>('/api/admin/payments');
        setPayments(res.payments);
      } else if (target === 'settings') {
        const [s, c] = await Promise.all([
          apiFetch<{ settings: SiteSettings }>('/api/admin/settings'),
          apiFetch<{ countries: CountryOption[] }>('/api/admin/countries'),
        ]);
        setSettings(s.settings);
        setCountries(c.countries);
      } else if (target === 'support') {
        const res = await apiFetch<{ tickets: SupportTicket[] }>('/api/admin/support');
        setTickets(res.tickets);
      } else if (target === 'audit') {
        const res = await apiFetch<{ logs: AuditLogRow[] }>('/api/admin/audit-logs');
        setAuditLogs(res.logs);
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load data.' });
    }
  }

  useEffect(() => {
    void loadTabData(tab);
  }, [tab]);

  async function inspectOrder(orderRef: string) {
    try {
      const res = await apiFetch<{ order: OrderDetail }>(`/api/admin/orders/${encodeURIComponent(orderRef)}`);
      setSelectedOrder(res.order);
      setReviewNote('');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to open order.' });
    }
  }

  async function reviewPayment(orderRef: string, decision: 'approve' | 'reject') {
    setNotice(null);
    try {
      const res = await apiFetch<{
        order: OrderDetail;
        allocation?: { allocatedCount: number; expectedCount: number; deliveryStatus: string };
      }>(`/api/admin/orders/${encodeURIComponent(orderRef)}/review-payment`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: reviewNote }),
      });
      setSelectedOrder(res.order);
      setNotice({
        type: 'ok',
        text:
          decision === 'approve'
            ? `Payment approved. Allocation: ${res.allocation?.allocatedCount}/${res.allocation?.expectedCount} (${res.allocation?.deliveryStatus}).`
            : 'Payment proof rejected and customer notified.',
      });
      await loadTabData('orders');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  }

  async function retryAllocate(orderRef: string) {
    setNotice(null);
    try {
      const res = await apiFetch<{
        order: OrderDetail;
        allocation: { allocatedCount: number; expectedCount: number; deliveryStatus: string };
      }>(`/api/admin/orders/${encodeURIComponent(orderRef)}/allocate`, { method: 'POST' });
      setSelectedOrder(res.order);
      setNotice({
        type: 'ok',
        text: `Allocation result: ${res.allocation.allocatedCount}/${res.allocation.expectedCount} (${res.allocation.deliveryStatus}).`,
      });
      await loadTabData('orders');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Allocation failed.' });
    }
  }

  async function handleAddStore(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/api/admin/stores', { method: 'POST', body: JSON.stringify(newStore) });
      setNewStore({ name: '', tagline: '', description: '', category: 'Digital Gaming' });
      setNotice({ type: 'ok', text: 'Store created.' });
      await loadTabData('stores');
      onSettingsUpdated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to create store.' });
    }
  }

  async function uploadStoreMedia(storeId: number, kind: 'logo' | 'image', file: File) {
    setNotice(null);
    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('file', file);
    try {
      await apiFetch(`/api/admin/stores/${storeId}/media`, { method: 'POST', body: fd });
      setNotice({ type: 'ok', text: `Store ${kind} uploaded.` });
      await loadTabData('stores');
      onSettingsUpdated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    }
  }

  async function toggleStore(store: StorePublic) {
    await apiFetch(`/api/admin/stores/${store.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !store.enabled }),
    });
    await loadTabData('stores');
    onSettingsUpdated();
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          ...newProduct,
          storeId: Number(newProduct.storeId),
          denominationValue: Number(newProduct.denominationValue),
          unitPrice: Number(newProduct.unitPrice),
        }),
      });
      setNewProduct((p) => ({ ...p, title: '', description: '' }));
      setNotice({ type: 'ok', text: 'Gift-card denomination added.' });
      await loadTabData('products');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to add product.' });
    }
  }

  async function uploadProductImage(productId: number, file: File) {
    setNotice(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      await apiFetch(`/api/admin/products/${productId}/image`, { method: 'POST', body: fd });
      setNotice({ type: 'ok', text: 'Official gift-card display image uploaded.' });
      await loadTabData('products');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    }
  }

  async function handleAddInventory(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('productId', String(invForm.productId));
      fd.append('code', invForm.code);
      fd.append('pin', invForm.pin);
      fd.append('regionRestriction', invForm.regionRestriction);
      fd.append('notes', invForm.notes);
      if (invFile) fd.append('file', invFile);
      await apiFetch('/api/admin/inventory', { method: 'POST', body: fd });
      setInvForm((f) => ({ ...f, code: '', pin: '', notes: '' }));
      setInvFile(null);
      setNotice({ type: 'ok', text: 'Gift card added to secure inventory vault.' });
      await loadTabData('inventory');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to add inventory.' });
    }
  }

  async function handleBulkInventory(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      const res = await apiFetch<{ addedCount: number }>('/api/admin/inventory/bulk', {
        method: 'POST',
        body: JSON.stringify(bulkForm),
      });
      setBulkForm((f) => ({ ...f, lines: '' }));
      setNotice({ type: 'ok', text: `Imported ${res.addedCount} gift-card code(s).` });
      await loadTabData('inventory');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Bulk import failed.' });
    }
  }

  async function revealInventoryCode(id: number) {
    const res = await apiFetch<{ code: string; pin: string }>(`/api/admin/inventory/${id}/reveal`);
    setRevealedItem({ id, code: res.code, pin: res.pin });
  }

  async function updateInventoryStatus(id: number, status: 'available' | 'disabled') {
    await apiFetch(`/api/admin/inventory/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadTabData('inventory');
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setNotice(null);
    try {
      const res = await apiFetch<{ settings: SiteSettings }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      setNotice({ type: 'ok', text: 'Marketplace settings saved and published.' });
      onSettingsUpdated();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  }

  async function toggleCountry(isoCode: string, enabled: boolean) {
    await apiFetch(`/api/admin/countries/${isoCode}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
    await loadTabData('settings');
    onSettingsUpdated();
  }

  async function replyTicket(id: number) {
    const reply = (replyDrafts[id] || '').trim();
    if (!reply) return;
    await apiFetch(`/api/admin/support/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply, status: 'resolved' }),
    });
    setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
    setNotice({ type: 'ok', text: 'Reply sent to customer.' });
    await loadTabData('support');
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Proofs', icon: ClipboardList },
    { id: 'inventory', label: 'Inventory Vault', icon: KeyRound },
    { id: 'stores', label: 'Stores', icon: Store },
    { id: 'products', label: 'Products & Pricing', icon: Tag },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'settings', label: 'Website & Rules', icon: Settings },
    { id: 'support', label: 'Support Queue', icon: MessageSquare },
    { id: 'audit', label: 'Audit Logs', icon: FileSearch },
  ];

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 grid lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 xl:col-span-2 bg-white border border-slate-200 p-3 space-y-1 lg:sticky lg:top-20">
          <div className="px-3 pb-3 mb-2 border-b border-slate-200">
            <div className="text-[11px] uppercase tracking-wider text-[#9A6F2E] font-semibold">Admin Console</div>
            <div className="text-sm font-medium text-slate-900 truncate mt-0.5">{user.fullName}</div>
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { setTab(item.id); setNotice(null); }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#0B1220] text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <div className="pt-2 mt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="lg:col-span-9 xl:col-span-10 space-y-6 min-w-0">
          {notice && (
            <div
              className={`p-3.5 border text-sm ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && dashboard && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-slate-900">Operations Overview</h1>
                  <p className="text-xs text-slate-500">Real-time database totals across orders, inventory, and customers.</p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadTabData('overview')}
                  className="px-3.5 py-2 border border-slate-300 bg-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>

              {!dashboard.security.vaultEncryptionConfigured && (
                <div className="p-4 bg-amber-50 border border-amber-200 flex items-start gap-3 text-sm text-amber-950">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                  <div>
                    <strong>Environment Setup Recommended:</strong> Set <code>INVENTORY_ENCRYPTION_KEY</code> in your server environment to encrypt stored gift-card codes at rest with AES-256-GCM before uploading live production inventory.
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Registered Customers', value: dashboard.stats.customers },
                  { label: 'Active Stores', value: dashboard.stats.activeStores },
                  { label: 'Available Cards', value: dashboard.stats.inventory.available },
                  { label: 'Sold Cards', value: dashboard.stats.inventory.sold },
                  { label: 'Pending Verification', value: dashboard.stats.orders.pendingVerification },
                  { label: 'Pending Fulfilment', value: dashboard.stats.orders.pendingFulfilment },
                  { label: 'Delivered Orders', value: dashboard.stats.orders.delivered },
                  { label: 'Open Support Tickets', value: dashboard.stats.openTickets },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 p-5">
                    <div className="text-xs text-slate-500">{kpi.label}</div>
                    <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 p-6">
                  <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
                    Confirmed Revenue (by Currency)
                  </h2>
                  {dashboard.stats.revenueByCurrency.length === 0 ? (
                    <p className="text-sm text-slate-500">No confirmed orders yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-200 text-sm">
                      {dashboard.stats.revenueByCurrency.map((row) => (
                        <div key={row.currency} className="py-2.5 flex justify-between">
                          <span className="font-mono text-slate-600">{row.currency} ({row.order_count} orders)</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(row.total, row.currency, currencies)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 p-6">
                  <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
                    External Service Readiness
                  </h2>
                  <div className="divide-y divide-slate-200 text-sm">
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-600">Stripe Checkout</span>
                      <span className={dashboard.security.stripeConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                        {dashboard.security.stripeConfigured ? 'Configured' : 'Awaiting STRIPE_SECRET_KEY'}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-600">Stripe Webhook</span>
                      <span className={dashboard.security.stripeWebhookConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                        {dashboard.security.stripeWebhookConfigured ? 'Configured' : 'Awaiting STRIPE_WEBHOOK_SECRET'}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-600">Email Provider</span>
                      <span className={dashboard.security.emailStatus.configured ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                        {dashboard.security.emailStatus.configured
                          ? `Configured (${dashboard.security.emailStatus.provider})`
                          : 'Awaiting RESEND_API_KEY / SMTP'}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-600">AI Receipt Verifier</span>
                      <span className={dashboard.security.aiConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                        {dashboard.security.aiConfigured ? 'Configured (Gemini)' : 'Awaiting GEMINI_API_KEY'}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-600">Vault Encryption</span>
                      <span className={dashboard.security.vaultEncryptionConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                        {dashboard.security.vaultEncryptionConfigured ? 'AES-256-GCM Active' : 'Env key unset'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ORDERS & PROOFS */}
          {tab === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-semibold text-slate-900">Orders & Payment Verification</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Search ref, email, name..."
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    className="border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <select
                    value={orderFilter}
                    onChange={(e) => setOrderFilter(e.target.value)}
                    className="border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">All statuses</option>
                    <option value="pending_verification">Pending Verification</option>
                    <option value="pending">Awaiting Payment</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadTabData('orders')}
                    className="px-4 py-2 bg-[#0B1220] text-white text-xs font-medium cursor-pointer"
                  >
                    Filter
                  </button>
                </div>
              </div>

              {selectedOrder && (
                <div className="bg-white border border-slate-900 p-6 space-y-5">
                  <div className="flex flex-wrap justify-between items-start gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <div className="font-mono text-xs text-slate-500">{selectedOrder.orderRef}</div>
                      <h2 className="font-display text-xl font-semibold text-slate-900">
                        {selectedOrder.store?.name} — {selectedOrder.customer?.fullName}
                      </h2>
                      <div className="text-xs text-slate-600 mt-1">
                        {selectedOrder.customer?.email} · {selectedOrder.countryName} · {selectedOrder.paymentMethod}
                      </div>
                    </div>
                    <button type="button" onClick={() => setSelectedOrder(null)} className="text-xs underline cursor-pointer">
                      Close Panel
                    </button>
                  </div>

                  <div className="grid md:grid-cols-2 gap-6 text-sm">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Items</div>
                      {selectedOrder.items.map((it) => (
                        <div key={it.id} className="flex justify-between py-1">
                          <span>{it.title} × {it.quantity}</span>
                          <span className="font-mono tabular-nums">{formatCurrency(it.lineTotal, it.currency, currencies)}</span>
                        </div>
                      ))}
                      <div className="flex justify-between pt-2 mt-2 border-t border-slate-200 font-semibold">
                        <span>Total</span>
                        <span className="font-mono tabular-nums">{formatCurrency(selectedOrder.totalAmount, selectedOrder.currency, currencies)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Submitted Proofs</div>
                      {selectedOrder.proofs.length === 0 ? (
                        <p className="text-xs text-slate-500">No proof uploaded.</p>
                      ) : (
                        selectedOrder.proofs.map((p) => (
                          <div key={p.id} className="p-3 bg-slate-50 border border-slate-200 text-xs space-y-1 mb-2">
                            <div className="flex justify-between">
                              <span className="font-semibold capitalize">{p.reviewStatus}</span>
                              <span>{formatDateTime(p.createdAt)}</span>
                            </div>
                            {p.customerNote && <p>{p.customerNote}</p>}
                            {p.fileUrl && (
                              <a href={p.fileUrl} target="_blank" rel="noreferrer" className="text-slate-900 underline">
                                Open Proof File ({p.originalName})
                              </a>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {selectedOrder.paymentStatus !== 'confirmed' && (
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <input
                        type="text"
                        placeholder="Verification note or rejection reason..."
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        className="w-full border border-slate-300 px-3 py-2 text-sm"
                      />
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => void reviewPayment(selectedOrder.orderRef, 'approve')}
                          className="px-5 py-2.5 bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Approve Payment & Allocate Cards
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewPayment(selectedOrder.orderRef, 'reject')}
                          className="px-5 py-2.5 bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Reject Payment
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedOrder.paymentStatus === 'confirmed' && selectedOrder.deliveryStatus === 'pending_fulfilment' && (
                    <div className="pt-4 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => void retryAllocate(selectedOrder.orderRef)}
                        className="px-5 py-2.5 bg-[#0B1220] text-white text-xs font-semibold cursor-pointer"
                      >
                        Retry Gift-Card Allocation From Available Stock
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Reference</th>
                      <th className="text-left px-4 py-3 font-medium">Customer</th>
                      <th className="text-left px-4 py-3 font-medium">Store</th>
                      <th className="text-right px-4 py-3 font-medium">Total</th>
                      <th className="text-left px-4 py-3 font-medium">Payment</th>
                      <th className="text-left px-4 py-3 font-medium">Delivery</th>
                      <th className="text-right px-4 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {orders.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500 text-sm">No matching orders.</td></tr>
                    ) : (
                      orders.map((ord) => {
                        const pMeta = paymentStatusLabel(ord.paymentStatus);
                        const dMeta = deliveryStatusLabel(ord.deliveryStatus);
                        return (
                          <tr key={ord.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-mono text-xs">{ord.orderRef}</td>
                            <td className="px-4 py-3 text-xs">{ord.customer?.fullName}<div className="text-slate-500">{ord.customer?.email}</div></td>
                            <td className="px-4 py-3 text-xs font-medium">{ord.store?.name}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{formatCurrency(ord.totalAmount, ord.currency, currencies)}</td>
                            <td className={`px-4 py-3 text-xs font-medium ${pMeta.className}`}>{pMeta.label}</td>
                            <td className={`px-4 py-3 text-xs font-medium ${dMeta.className}`}>{dMeta.label}</td>
                            <td className="px-4 py-3 text-right">
                              <button type="button" onClick={() => void inspectOrder(ord.orderRef)} className="text-xs font-medium underline cursor-pointer">
                                Manage
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* INVENTORY VAULT */}
          {tab === 'inventory' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-semibold text-slate-900">Gift-Card Inventory Vault</h1>

              <div className="grid lg:grid-cols-2 gap-6">
                {/* Single Card Upload (with exact card image/PDF!) */}
                <form onSubmit={handleAddInventory} className="bg-white border border-slate-200 p-6 space-y-4">
                  <h2 className="font-display text-base font-semibold text-slate-900">Add Single Gift Card (With Image / PDF)</h2>
                  <select
                    required
                    value={invForm.productId}
                    onChange={(e) => setInvForm({ ...invForm, productId: Number(e.target.value) })}
                    className="w-full border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.storeName} — {p.title}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Genuine gift-card code"
                    value={invForm.code}
                    onChange={(e) => setInvForm({ ...invForm, code: e.target.value })}
                    className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="PIN / password (optional)"
                      value={invForm.pin}
                      onChange={(e) => setInvForm({ ...invForm, pin: e.target.value })}
                      className="border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                    <input
                      type="text"
                      placeholder="Region (e.g. Global, US)"
                      value={invForm.regionRestriction}
                      onChange={(e) => setInvForm({ ...invForm, regionRestriction: e.target.value })}
                      className="border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <label className="flex items-center gap-2 border border-dashed border-slate-300 p-3 text-xs text-slate-700 cursor-pointer bg-slate-50">
                    <Upload className="w-4 h-4 shrink-0" />
                    <span className="truncate">{invFile ? invFile.name : 'Upload exact gift-card image or PDF (optional)'}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf"
                      className="sr-only"
                      onChange={(e) => setInvFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <button type="submit" className="px-5 py-2.5 bg-[#0B1220] text-white text-xs font-semibold cursor-pointer">
                    Save to Inventory Vault
                  </button>
                </form>

                {/* Bulk Import */}
                <form onSubmit={handleBulkInventory} className="bg-white border border-slate-200 p-6 space-y-4">
                  <h2 className="font-display text-base font-semibold text-slate-900">Bulk Import Codes</h2>
                  <select
                    required
                    value={bulkForm.productId}
                    onChange={(e) => setBulkForm({ ...bulkForm, productId: Number(e.target.value) })}
                    className="w-full border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.storeName} — {p.title}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Region restriction (e.g. Global, US)"
                    value={bulkForm.regionRestriction}
                    onChange={(e) => setBulkForm({ ...bulkForm, regionRestriction: e.target.value })}
                    className="w-full border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={5}
                    required
                    placeholder={'One card per line. Format: CODE or CODE|PIN'}
                    value={bulkForm.lines}
                    onChange={(e) => setBulkForm({ ...bulkForm, lines: e.target.value })}
                    className="w-full border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                  <button type="submit" className="px-5 py-2.5 bg-[#0B1220] text-white text-xs font-semibold cursor-pointer">
                    Import Batch
                  </button>
                </form>
              </div>

              {revealedItem && (
                <div className="p-4 bg-white border border-slate-900 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div>
                    <span className="text-xs text-slate-500">Inventory #{revealedItem.id} · </span>
                    <code className="font-mono font-semibold text-slate-900">{revealedItem.code}</code>
                    {revealedItem.pin && <span className="ml-4 font-mono text-slate-700">PIN: {revealedItem.pin}</span>}
                  </div>
                  <button type="button" onClick={() => setRevealedItem(null)} className="text-xs underline cursor-pointer">Hide</button>
                </div>
              )}

              <div className="bg-white border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">ID</th>
                      <th className="text-left px-4 py-3 font-medium">Store / Product</th>
                      <th className="text-left px-4 py-3 font-medium">Code</th>
                      <th className="text-left px-4 py-3 font-medium">Region</th>
                      <th className="text-left px-4 py-3 font-medium">Asset</th>
                      <th className="text-left px-4 py-3 font-medium">Status</th>
                      <th className="text-right px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {inventory.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500 text-sm">No gift-card inventory uploaded yet.</td></tr>
                    ) : (
                      inventory.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-xs">{item.id}</td>
                          <td className="px-4 py-3 text-xs"><div className="font-medium">{item.storeName}</div><div className="text-slate-500">{item.denominationLabel}</div></td>
                          <td className="px-4 py-3 font-mono text-xs">{item.codeMasked}{item.hasPin ? ' + PIN' : ''}</td>
                          <td className="px-4 py-3 text-xs">{item.regionRestriction}</td>
                          <td className="px-4 py-3 text-xs">{item.hasFile ? item.fileName : '—'}</td>
                          <td className="px-4 py-3 text-xs capitalize font-medium">{item.status}</td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            <button type="button" onClick={() => void revealInventoryCode(item.id)} className="text-xs underline inline-flex items-center gap-1 cursor-pointer">
                              <Eye className="w-3 h-3" /> Reveal
                            </button>
                            {item.status !== 'sold' && (
                              <button
                                type="button"
                                onClick={() => void updateInventoryStatus(item.id, item.status === 'available' ? 'disabled' : 'available')}
                                className="text-xs text-slate-700 underline cursor-pointer"
                              >
                                {item.status === 'available' ? 'Disable' : 'Enable'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STORES */}
          {tab === 'stores' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-semibold text-slate-900">Manage Stores</h1>

              <form onSubmit={handleAddStore} className="bg-white border border-slate-200 p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                <input required placeholder="Store name" value={newStore.name} onChange={(e) => setNewStore({ ...newStore, name: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Category" value={newStore.category} onChange={(e) => setNewStore({ ...newStore, category: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Short description" value={newStore.description} onChange={(e) => setNewStore({ ...newStore, description: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
                <button type="submit" className="py-2 px-4 bg-[#0B1220] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <Plus className="w-4 h-4" /> Add Store
                </button>
              </form>

              <div className="bg-white border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Store</th>
                      <th className="text-right px-4 py-3 font-medium">Products</th>
                      <th className="text-right px-4 py-3 font-medium">Available</th>
                      <th className="text-right px-4 py-3 font-medium">Sold</th>
                      <th className="text-left px-4 py-3 font-medium">Upload Media</th>
                      <th className="text-right px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {stores.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{s.name}</div>
                          <div className="text-xs text-slate-500">{s.category}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{s.productCount ?? 0}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{s.availableCount ?? 0}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{s.soldCount ?? 0}</td>
                        <td className="px-4 py-3 space-x-3 text-xs whitespace-nowrap">
                          <label className="underline cursor-pointer">
                            Logo
                            <input type="file" accept=".png,.jpg,.jpeg,.webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadStoreMedia(s.id, 'logo', f); }} />
                          </label>
                          <label className="underline cursor-pointer">
                            Banner
                            <input type="file" accept=".png,.jpg,.jpeg,.webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadStoreMedia(s.id, 'image', f); }} />
                          </label>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => void toggleStore(s)} className="text-xs underline cursor-pointer">
                            {s.enabled ? 'Enabled (Disable)' : 'Disabled (Enable)'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PRODUCTS & PRICING */}
          {tab === 'products' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-semibold text-slate-900">Gift-Card Products & Pricing</h1>
              <form onSubmit={handleAddProduct} className="bg-white border border-slate-200 p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-slate-900">Add New Denomination</h2>
                <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <select value={newProduct.storeId} onChange={(e) => setNewProduct({ ...newProduct, storeId: Number(e.target.value) })} className="border border-slate-300 bg-white px-3 py-2 text-xs">
                    {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input required placeholder="Title (e.g. Steam — $50)" value={newProduct.title} onChange={(e) => setNewProduct({ ...newProduct, title: e.target.value })} className="border border-slate-300 px-3 py-2 text-xs sm:col-span-2" />
                  <input required placeholder="Label ($50)" value={newProduct.denominationLabel} onChange={(e) => setNewProduct({ ...newProduct, denominationLabel: e.target.value })} className="border border-slate-300 px-3 py-2 text-xs" />
                  <input type="number" step="0.01" required placeholder="Face value" value={newProduct.denominationValue} onChange={(e) => setNewProduct({ ...newProduct, denominationValue: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 text-xs" />
                  <input type="number" step="0.01" required placeholder="Sale price" value={newProduct.unitPrice} onChange={(e) => setNewProduct({ ...newProduct, unitPrice: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <input placeholder="Price Currency (NGN, USD, GBP...)" value={newProduct.priceCurrency} onChange={(e) => setNewProduct({ ...newProduct, priceCurrency: e.target.value.toUpperCase() })} className="border border-slate-300 px-3 py-2 text-xs font-mono" />
                  <input placeholder="Region (Global, US, EU)" value={newProduct.regionRestriction} onChange={(e) => setNewProduct({ ...newProduct, regionRestriction: e.target.value })} className="border border-slate-300 px-3 py-2 text-xs" />
                  <button type="submit" className="bg-[#0B1220] text-white text-xs font-semibold py-2 px-4 cursor-pointer">Add Denomination</button>
                </div>
              </form>

              <div className="bg-white border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Store / Title</th>
                      <th className="text-left px-4 py-3 font-medium">Denomination</th>
                      <th className="text-right px-4 py-3 font-medium">Configured Price</th>
                      <th className="text-right px-4 py-3 font-medium">Stock (Avail/Sold)</th>
                      <th className="text-left px-4 py-3 font-medium">Card Image</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 text-xs"><div className="font-medium text-slate-900">{p.storeName}</div><div className="text-slate-500">{p.title}</div></td>
                        <td className="px-4 py-3 font-mono text-xs">{p.denominationLabel} · {p.regionRestriction}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{formatCurrency(p.unitPrice, p.priceCurrency, currencies)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{p.availableCount ?? 0} / {p.soldCount ?? 0}</td>
                        <td className="px-4 py-3 text-xs">
                          <label className="underline cursor-pointer">
                            {p.cardImageUrl ? 'Replace Card Image' : 'Upload Official Image'}
                            <input type="file" accept=".png,.jpg,.jpeg,.webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadProductImage(p.id, f); }} />
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CUSTOMERS */}
          {tab === 'customers' && (
            <div className="bg-white border border-slate-200 overflow-x-auto">
              <div className="p-5 border-b border-slate-200 font-display text-lg font-semibold">Registered Customers</div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Name</th>
                    <th className="text-left px-4 py-3 font-medium">Email</th>
                    <th className="text-left px-4 py-3 font-medium">Country</th>
                    <th className="text-right px-4 py-3 font-medium">Orders</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                    <th className="text-right px-4 py-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {customers.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500 text-sm">No customers registered yet.</td></tr>
                  ) : (
                    customers.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3 font-medium text-xs">{c.fullName}</td>
                        <td className="px-4 py-3 text-xs">{c.email}</td>
                        <td className="px-4 py-3 text-xs">{c.countryName}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{c.orderCount ?? 0}</td>
                        <td className="px-4 py-3 text-xs capitalize">{c.status}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/customers/${c.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: c.status === 'active' ? 'suspended' : 'active' }),
                              });
                              await loadTabData('customers');
                            }}
                            className="text-xs underline cursor-pointer"
                          >
                            {c.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* PAYMENTS LEDGER */}
          {tab === 'payments' && (
            <div className="bg-white border border-slate-200 overflow-x-auto">
              <div className="p-5 border-b border-slate-200 font-display text-lg font-semibold">Payments Ledger</div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Order Ref</th>
                    <th className="text-left px-4 py-3 font-medium">External Ref</th>
                    <th className="text-left px-4 py-3 font-medium">Provider</th>
                    <th className="text-right px-4 py-3 font-medium">Amount</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                    <th className="text-left px-4 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payments.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500 text-sm">No payment records yet.</td></tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-xs">{p.order_ref}</td>
                        <td className="px-4 py-3 font-mono text-xs truncate max-w-[180px]">{p.external_ref}</td>
                        <td className="px-4 py-3 text-xs uppercase">{p.provider}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{formatCurrency(p.amount, p.currency, currencies)}</td>
                        <td className="px-4 py-3 text-xs capitalize">{p.status.replace('_', ' ')}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(p.created_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* WEBSITE, PRICING RULES & COUNTRIES */}
          {tab === 'settings' && settings && (
            <div className="space-y-6">
              <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 p-6 space-y-5">
                <h1 className="font-display text-2xl font-semibold text-slate-900">Website, Order Rules & Payment Settings</h1>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Minimum Order Quantity</label>
                    <input type="number" min={1} value={settings.minOrderQuantity} onChange={(e) => setSettings({ ...settings, minOrderQuantity: Number(e.target.value) })} className="w-full border border-slate-300 px-3 py-2 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Base Currency</label>
                    <input value={settings.baseCurrency} onChange={(e) => setSettings({ ...settings, baseCurrency: e.target.value.toUpperCase() })} className="w-full border border-slate-300 px-3 py-2 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Flat Service Fee</label>
                    <input type="number" min={0} step="0.01" value={settings.serviceFeeFlat} onChange={(e) => setSettings({ ...settings, serviceFeeFlat: Number(e.target.value) })} className="w-full border border-slate-300 px-3 py-2 text-sm font-mono" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hero Headline</label>
                  <input value={settings.heroTitle} onChange={(e) => setSettings({ ...settings, heroTitle: e.target.value })} className="w-full border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hero Subtitle</label>
                  <textarea rows={2} value={settings.heroSubtitle} onChange={(e) => setSettings({ ...settings, heroSubtitle: e.target.value })} className="w-full border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Announcement Banner (leave blank to hide)</label>
                  <input value={settings.announcementBanner} onChange={(e) => setSettings({ ...settings, announcementBanner: e.target.value })} className="w-full border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
                    <input
                      value={settings.bankName || ''}
                      onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                      className="w-full border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Moniepoint"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Bank Account Number</label>
                    <input
                      value={settings.bankAccountNumber || ''}
                      onChange={(e) => setSettings({ ...settings, bankAccountNumber: e.target.value })}
                      className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
                      placeholder="5326431795"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Manual Bank Transfer Instructions</label>
                  <textarea rows={3} value={settings.bankTransferInstructions} onChange={(e) => setSettings({ ...settings, bankTransferInstructions: e.target.value })} className="w-full border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="flex flex-wrap gap-6 text-sm">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={settings.manualTransferEnabled} onChange={(e) => setSettings({ ...settings, manualTransferEnabled: e.target.checked })} />
                    <span>Enable Manual Bank Transfer</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={Boolean(settings.aiAutoVerifyEnabled)} onChange={(e) => setSettings({ ...settings, aiAutoVerifyEnabled: e.target.checked })} />
                    <span>Enable Instant AI Receipt Verification</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={settings.stripeEnabled} onChange={(e) => setSettings({ ...settings, stripeEnabled: e.target.checked })} />
                    <span>Enable Stripe Checkout (requires server key)</span>
                  </label>
                </div>
                <button type="submit" className="px-6 py-2.5 bg-[#0B1220] text-white text-sm font-medium cursor-pointer">Save Settings</button>
              </form>

              <div className="bg-white border border-slate-200 p-6">
                <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
                  Supported Countries (Nigeria permanently excluded)
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-72 overflow-y-auto text-xs">
                  {countries.map((c) => (
                    <label key={c.isoCode} className="flex items-center gap-2 p-2 border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(c.enabled)}
                        onChange={(e) => void toggleCountry(c.isoCode, e.target.checked)}
                      />
                      <span className="truncate">{c.name} ({c.currencyCode})</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SUPPORT QUEUE */}
          {tab === 'support' && (
            <div className="bg-white border border-slate-200 divide-y divide-slate-200">
              <div className="p-5 font-display text-lg font-semibold">Support Queue</div>
              {tickets.length === 0 ? (
                <p className="p-8 text-sm text-slate-500 text-center">No support requests submitted.</p>
              ) : (
                tickets.map((t) => (
                  <div key={t.id} className="p-5 space-y-2 text-sm">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span className="font-mono">{t.ticket_ref} · {t.guest_name} ({t.guest_email})</span>
                      <span className="capitalize font-medium text-slate-800">{t.status}</span>
                    </div>
                    <div className="font-semibold text-slate-900">{t.subject} {t.order_ref && <span className="font-mono text-xs text-slate-500">({t.order_ref})</span>}</div>
                    <p className="text-slate-600">{t.message}</p>
                    {t.admin_reply && (
                      <div className="p-3 bg-slate-50 border border-slate-200 text-xs"><strong>Replied:</strong> {t.admin_reply}</div>
                    )}
                    <div className="flex gap-2 pt-2">
                      <input
                        type="text"
                        placeholder="Write response..."
                        value={replyDrafts[t.id] || ''}
                        onChange={(e) => setReplyDrafts({ ...replyDrafts, [t.id]: e.target.value })}
                        className="flex-1 border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <button type="button" onClick={() => void replyTicket(t.id)} className="px-4 py-1.5 bg-[#0B1220] text-white text-xs font-medium cursor-pointer">
                        Send Reply
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* AUDIT LOGS */}
          {tab === 'audit' && (
            <div className="bg-white border border-slate-200 overflow-x-auto">
              <div className="p-5 border-b border-slate-200 font-display text-lg font-semibold">Administrator Audit Logs</div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Time</th>
                    <th className="text-left px-4 py-3 font-medium">Actor</th>
                    <th className="text-left px-4 py-3 font-medium">Action</th>
                    <th className="text-left px-4 py-3 font-medium">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                      <td className="px-4 py-2.5">{log.actor_email}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{log.action}</td>
                      <td className="px-4 py-2.5 text-slate-600">{log.entity_type} {log.entity_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
