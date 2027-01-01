import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  User,
  Lock,
  MessageSquare,
  Bell,
  LogOut,
  ArrowRight,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  deliveryStatusLabel,
  formatCurrency,
  formatDateTime,
  paymentStatusLabel,
} from '../lib/format';
import type {
  AppNotification,
  CountryOption,
  CurrencyMeta,
  OrderDetail,
  PublicUser,
  SupportTicket,
} from '../types';

type Tab = 'overview' | 'orders' | 'profile' | 'security' | 'support' | 'notifications';

interface CustomerDashboardProps {
  user: PublicUser;
  countries: CountryOption[];
  currencies: Record<string, CurrencyMeta>;
  onUserUpdated: (user: PublicUser) => void;
  onOpenOrder: (orderRef: string) => void;
  onExploreStores: () => void;
  onLogout: () => void;
}

export function CustomerDashboard({
  user,
  countries,
  currencies,
  onUserUpdated,
  onOpenOrder,
  onExploreStores,
  onLogout,
}: CustomerDashboardProps) {
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState({
    totalOrders: 0,
    deliveredOrders: 0,
    pendingOrders: 0,
    deliveredCards: 0,
    unreadNotifications: 0,
  });
  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const [profile, setProfile] = useState({
    fullName: user.fullName,
    phone: user.phone,
    countryCode: user.countryCode,
    stateRegion: user.stateRegion,
    city: user.city,
    address: user.address,
  });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [ticketForm, setTicketForm] = useState({ orderRef: '', category: 'Order Issue', subject: '', message: '' });
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function refreshAll() {
    setLoading(true);
    try {
      const [ov, ord, tix, notifs] = await Promise.all([
        apiFetch<{ stats: typeof stats }>('/api/customer/overview'),
        apiFetch<{ orders: OrderDetail[] }>('/api/orders'),
        apiFetch<{ tickets: SupportTicket[] }>('/api/support/tickets'),
        apiFetch<{ notifications: AppNotification[] }>('/api/notifications'),
      ]);
      setStats(ov.stats);
      setOrders(ord.orders);
      setTickets(tix.tickets);
      setNotifications(notifs.notifications);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshAll();
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: PublicUser }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(profile),
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save profile.' });
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setFeedback({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setFeedback({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to update password.' });
    }
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify(ticketForm),
      });
      setTicketForm({ orderRef: '', category: 'Order Issue', subject: '', message: '' });
      setFeedback({ type: 'ok', text: 'Support ticket submitted.' });
      const res = await apiFetch<{ tickets: SupportTicket[] }>('/api/support/tickets');
      setTickets(res.tickets);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to submit ticket.' });
    }
  }

  async function markNotificationsRead() {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setStats((s) => ({ ...s, unreadNotifications: 0 }));
    setNotifications((list) => list.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
  }

  const navItems: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Cards', icon: ShoppingBag },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'security', label: 'Password', icon: Lock },
    { id: 'support', label: 'Support', icon: MessageSquare },
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 p-4 space-y-1">
          <div className="px-3 pb-4 mb-3 border-b border-slate-200">
            <div className="text-xs text-slate-500">Customer Account</div>
            <div className="font-display font-semibold text-slate-900 truncate">{user.fullName}</div>
            <div className="text-xs text-slate-500 truncate">{user.email}</div>
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { setTab(item.id); setFeedback(null); }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'bg-[#0B1220] text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'notifications' && stats.unreadNotifications > 0 && (
                  <span className="font-mono text-xs tabular-nums">{stats.unreadNotifications}</span>
                )}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="lg:col-span-9 min-w-0 space-y-6">
          {feedback && (
            <div
              className={`p-3.5 border text-sm ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-slate-900">Account Overview</h1>
                  <p className="text-sm text-slate-600">
                    {user.countryName} · {user.emailVerified ? 'Email verified' : 'Email verification pending'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onExploreStores}
                  className="px-5 py-2.5 bg-[#0B1220] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Browse Stores</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Orders', value: stats.totalOrders },
                  { label: 'Pending Payment', value: stats.pendingOrders },
                  { label: 'Delivered Orders', value: stats.deliveredOrders },
                  { label: 'Cards Received', value: stats.deliveredCards },
                ].map((k) => (
                  <div key={k.label} className="bg-white border border-slate-200 p-5">
                    <div className="text-xs text-slate-500">{k.label}</div>
                    <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {loading ? '—' : k.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200">
                <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">Recent Orders</h2>
                  <button type="button" onClick={() => setTab('orders')} className="text-xs text-slate-600 underline cursor-pointer">
                    View all
                  </button>
                </div>
                {orders.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    You have not placed any orders yet. Explore our featured gift-card stores to get started.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="text-left px-5 py-3 font-medium">Reference</th>
                          <th className="text-left px-5 py-3 font-medium">Store</th>
                          <th className="text-right px-5 py-3 font-medium">Total</th>
                          <th className="text-left px-5 py-3 font-medium">Payment</th>
                          <th className="text-left px-5 py-3 font-medium">Delivery</th>
                          <th className="text-right px-5 py-3 font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {orders.slice(0, 5).map((ord) => {
                          const pMeta = paymentStatusLabel(ord.paymentStatus);
                          const dMeta = deliveryStatusLabel(ord.deliveryStatus);
                          return (
                            <tr key={ord.id} className="hover:bg-slate-50">
                              <td className="px-5 py-3 font-mono text-xs">{ord.orderRef}</td>
                              <td className="px-5 py-3 font-medium">{ord.store?.name}</td>
                              <td className="px-5 py-3 text-right font-mono tabular-nums">
                                {formatCurrency(ord.totalAmount, ord.currency, currencies)}
                              </td>
                              <td className={`px-5 py-3 text-xs font-medium ${pMeta.className}`}>{pMeta.label}</td>
                              <td className={`px-5 py-3 text-xs font-medium ${dMeta.className}`}>{dMeta.label}</td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onOpenOrder(ord.orderRef)}
                                  className="text-xs font-medium text-slate-900 underline cursor-pointer"
                                >
                                  Open
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="bg-white border border-slate-200">
              <div className="p-5 border-b border-slate-200">
                <h1 className="font-display text-xl font-semibold text-slate-900">Purchase History & Delivered Cards</h1>
                <p className="text-xs text-slate-500 mt-1">
                  Open any confirmed order to securely view, copy, and download your allocated gift-card details.
                </p>
              </div>
              {orders.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">No orders yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="text-left px-5 py-3 font-medium">Reference</th>
                        <th className="text-left px-5 py-3 font-medium">Store</th>
                        <th className="text-right px-5 py-3 font-medium">Qty</th>
                        <th className="text-right px-5 py-3 font-medium">Total</th>
                        <th className="text-left px-5 py-3 font-medium">Status</th>
                        <th className="text-left px-5 py-3 font-medium">Date</th>
                        <th className="text-right px-5 py-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {orders.map((ord) => {
                        const pMeta = paymentStatusLabel(ord.paymentStatus);
                        const dMeta = deliveryStatusLabel(ord.deliveryStatus);
                        return (
                          <tr key={ord.id} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-mono text-xs">{ord.orderRef}</td>
                            <td className="px-5 py-3 font-medium">{ord.store?.name}</td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums">{ord.totalQuantity}</td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums">
                              {formatCurrency(ord.totalAmount, ord.currency, currencies)}
                            </td>
                            <td className="px-5 py-3 text-xs">
                              <span className={`font-medium ${pMeta.className}`}>{pMeta.label}</span>
                              <span className="text-slate-400"> · </span>
                              <span className={dMeta.className}>{dMeta.label}</span>
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(ord.createdAt)}</td>
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => onOpenOrder(ord.orderRef)}
                                className="px-3 py-1.5 bg-[#0B1220] text-white text-xs font-medium cursor-pointer"
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 p-6 space-y-5">
              <h1 className="font-display text-xl font-semibold text-slate-900">Profile Settings</h1>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={profile.fullName}
                    onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone Number</label>
                  <input
                    type="text"
                    value={profile.phone}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Country (Nigeria excluded)</label>
                  <select
                    value={profile.countryCode}
                    onChange={(e) => setProfile({ ...profile, countryCode: e.target.value })}
                    className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  >
                    {countries.map((c) => (
                      <option key={c.isoCode} value={c.isoCode}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">State / Region</label>
                  <input
                    type="text"
                    value={profile.stateRegion}
                    onChange={(e) => setProfile({ ...profile, stateRegion: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">City</label>
                  <input
                    type="text"
                    value={profile.city}
                    onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Address</label>
                  <input
                    type="text"
                    value={profile.address}
                    onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                    className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <button type="submit" className="px-6 py-2.5 bg-[#0B1220] text-white text-sm font-medium cursor-pointer">
                Save Changes
              </button>
            </form>
          )}

          {tab === 'security' && (
            <form onSubmit={handleChangePassword} className="bg-white border border-slate-200 p-6 space-y-4 max-w-lg">
              <h1 className="font-display text-xl font-semibold text-slate-900">Change Password</h1>
              <input
                type="password"
                required
                placeholder="Current password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="New password (8+ characters)"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Confirm new password"
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                className="w-full border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <button type="submit" className="px-6 py-2.5 bg-[#0B1220] text-white text-sm font-medium cursor-pointer">
                Update Password
              </button>
            </form>
          )}

          {tab === 'support' && (
            <div className="space-y-6">
              <form onSubmit={handleSubmitTicket} className="bg-white border border-slate-200 p-6 space-y-4">
                <h1 className="font-display text-xl font-semibold text-slate-900">Submit Support Request</h1>
                <div className="grid sm:grid-cols-2 gap-4">
                  <select
                    value={ticketForm.category}
                    onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                    className="border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option>Order Issue</option>
                    <option>Payment Problem</option>
                    <option>Missing Gift Card</option>
                    <option>General Inquiry</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Order reference (optional)"
                    value={ticketForm.orderRef}
                    onChange={(e) => setTicketForm({ ...ticketForm, orderRef: e.target.value })}
                    className="border border-slate-300 px-3 py-2.5 text-sm font-mono"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Subject"
                  value={ticketForm.subject}
                  onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                  className="w-full border border-slate-300 px-3 py-2.5 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  placeholder="Describe your issue"
                  value={ticketForm.message}
                  onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
                  className="w-full border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button type="submit" className="px-6 py-2.5 bg-[#0B1220] text-white text-sm font-medium cursor-pointer">
                  Send Ticket
                </button>
              </form>

              <div className="bg-white border border-slate-200 divide-y divide-slate-200">
                <div className="p-4 font-display font-semibold text-slate-900">Your Tickets</div>
                {tickets.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">No support tickets submitted yet.</p>
                ) : (
                  tickets.map((t) => (
                    <div key={t.id} className="p-5 space-y-2 text-sm">
                      <div className="flex justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono">{t.ticket_ref}</span>
                        <span className="capitalize font-medium text-slate-700">{t.status.replace('_', ' ')}</span>
                      </div>
                      <div className="font-semibold text-slate-900">{t.subject}</div>
                      <p className="text-slate-600">{t.message}</p>
                      {t.admin_reply && (
                        <div className="mt-2 p-3 bg-slate-50 border border-slate-200 text-xs text-slate-800">
                          <strong>Support Reply:</strong> {t.admin_reply}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-slate-200">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <h1 className="font-display text-xl font-semibold text-slate-900">Notifications</h1>
                <button
                  type="button"
                  onClick={() => void markNotificationsRead()}
                  className="text-xs text-slate-700 underline cursor-pointer"
                >
                  Mark all read
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="p-8 text-sm text-slate-500 text-center">No notifications yet.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {notifications.map((n) => (
                    <div key={n.id} className={`p-5 ${n.read_at ? 'bg-white' : 'bg-slate-50'}`}>
                      <div className="flex justify-between gap-3 text-xs text-slate-500">
                        <span className="font-semibold text-slate-900">{n.title}</span>
                        <span>{formatDateTime(n.created_at)}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
