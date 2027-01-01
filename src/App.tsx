import React, { useCallback, useEffect, useState } from 'react';
import { Navbar, ActiveRoute } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { StoreView } from './components/StoreView';
import { AuthScreen, AuthMode } from './components/AuthModal';
import { CheckoutView } from './components/CheckoutView';
import { OrderDetailView } from './components/OrderDetailView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { apiFetch, clearAuthToken } from './lib/api';
import type {
  BootstrapResponse,
  CartEntry,
  OrderDetail,
  PublicUser,
  StorePublic,
} from './types';

export default function App() {
  const [boot, setBoot] = useState<BootstrapResponse | null>(null);
  const [bootError, setBootError] = useState('');
  const [route, setRoute] = useState<ActiveRoute>('home');
  const [activeStoreSlug, setActiveStoreSlug] = useState('');
  const [activeOrderRef, setActiveOrderRef] = useState('');
  const [stripeSessionId, setStripeSessionId] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('US');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authContextMsg, setAuthContextMsg] = useState('');
  const [postAuthTarget, setPostAuthTarget] = useState<{ route: ActiveRoute; storeSlug?: string } | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    store: StorePublic;
    cart: CartEntry[];
    serviceFee: number;
  } | null>(null);
  const [bannerMsg, setBannerMsg] = useState('');

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapResponse>('/api/public/bootstrap');
      setBoot(data);
      setBootError('');
      setSelectedCountry((prev) => {
        if (data.countries.some((c) => c.isoCode === prev)) return prev;
        if (data.user && data.countries.some((c) => c.isoCode === data.user?.countryCode)) {
          return data.user.countryCode;
        }
        return data.countries[0]?.isoCode || 'US';
      });
      return data;
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to connect to KARDIVO server.');
      return null;
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verify_email');
    const orderParam = params.get('order');
    const stripeParam = params.get('stripe_session_id');

    void loadBootstrap().then((data) => {
      if (verifyToken) {
        void apiFetch<{ message: string }>('/api/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token: verifyToken }),
        })
          .then((res) => setBannerMsg(res.message))
          .catch((err) => setBannerMsg(err instanceof Error ? err.message : 'Email verification failed.'));
        window.history.replaceState({}, '', window.location.pathname);
      }
      if (orderParam && data?.user) {
        setActiveOrderRef(orderParam);
        if (stripeParam) setStripeSessionId(stripeParam);
        setRoute('order');
        window.history.replaceState({}, '', window.location.pathname);
      } else if (orderParam && !data?.user) {
        setAuthMode('login');
        setAuthContextMsg('Please sign in to view your order and verify payment.');
        setRoute('auth');
      }
    });
  }, [loadBootstrap]);

  function handleNavigate(target: ActiveRoute, sectionId?: string) {
    if (target === 'auth' && sectionId === 'admin') {
      if (boot?.user?.role === 'admin') {
        setRoute('admin');
        return;
      }
      setAuthMode(boot?.needsAdminSetup ? 'admin-setup' : 'login');
      setAuthContextMsg(
        boot?.needsAdminSetup
          ? 'Initialize your administrator account below or sign in with an existing account.'
          : 'Sign in with your administrator credentials.'
      );
      setPostAuthTarget({ route: 'admin' });
      setRoute('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setRoute(target);
    if (target === 'home' && sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handlePrimaryAction() {
    if (boot?.user) {
      setRoute(boot.user.role === 'admin' ? 'admin' : 'account');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      handleNavigate('home', 'stores');
    }
  }

  function handleEnterStore(slug: string) {
    setActiveStoreSlug(slug);
    setRoute('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenAuth(mode: 'login' | 'register' | 'admin') {
    if (mode === 'admin') {
      handleNavigate('auth', 'admin');
      return;
    }
    setAuthMode(mode);
    setAuthContextMsg('');
    setPostAuthTarget(null);
    setRoute('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAuthSuccess(user: PublicUser) {
    setBoot((prev) => (prev ? { ...prev, user, needsAdminSetup: user.role === 'admin' ? false : prev.needsAdminSetup } : prev));
    setAuthContextMsg('');
    if (postAuthTarget) {
      const target = postAuthTarget;
      setPostAuthTarget(null);
      if (target.route === 'admin' && user.role === 'admin') {
        setRoute('admin');
        return;
      }
      if (target.route === 'store' && target.storeSlug) {
        setActiveStoreSlug(target.storeSlug);
        setRoute('store');
        return;
      }
    }
    setRoute(user.role === 'admin' ? 'admin' : 'account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearAuthToken();
    setBoot((prev) => (prev ? { ...prev, user: null } : prev));
    setPendingCheckout(null);
    setRoute('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center bg-slate-50">
        <h1 className="font-display text-2xl font-semibold text-slate-900">KARDIVO Unavailable</h1>
        <p className="mt-2 text-sm text-slate-600 max-w-md">{bootError}</p>
        <button
          type="button"
          onClick={() => void loadBootstrap()}
          className="mt-6 px-5 py-2.5 bg-[#0B1220] text-white text-sm font-medium cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!boot) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white">
        <div className="h-10 w-10 rounded-full border-2 border-slate-200 border-t-[#0B1220] kardivo-spinner" />
        <p className="mt-4 text-xs tracking-[0.14em] uppercase text-slate-500">Loading KARDIVO</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-white text-slate-900 flex flex-col">
      <Navbar
        user={boot.user}
        route={route}
        announcement={boot.settings.announcementBanner}
        onNavigate={handleNavigate}
        onPrimaryAction={handlePrimaryAction}
      />

      {bannerMsg && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2.5 text-sm text-emerald-900 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="break-words">{bannerMsg}</span>
          <button type="button" onClick={() => setBannerMsg('')} className="text-xs underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1 w-full min-w-0">
        {route === 'home' && (
          <HomePage
            settings={boot.settings}
            stores={boot.stores}
            countries={boot.countries}
            selectedCountry={selectedCountry}
            user={boot.user}
            onSelectCountry={setSelectedCountry}
            onEnterStore={handleEnterStore}
            onOpenAuth={handleOpenAuth}
            onOpenAccount={() => setRoute(boot.user?.role === 'admin' ? 'admin' : 'account')}
          />
        )}

        {route === 'store' && activeStoreSlug && (
          <StoreView
            slug={activeStoreSlug}
            countries={boot.countries}
            currencies={boot.currencies}
            selectedCountry={selectedCountry}
            user={boot.user}
            onSelectCountry={setSelectedCountry}
            onBackHome={() => handleNavigate('home', 'stores')}
            onRequireAuth={(msg) => {
              setAuthMode('register');
              setAuthContextMsg(msg);
              setPostAuthTarget({ route: 'store', storeSlug: activeStoreSlug });
              setRoute('auth');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onProceedCheckout={(store, cart, _minQty, serviceFee) => {
              setPendingCheckout({ store, cart, serviceFee });
              setRoute('checkout');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {route === 'checkout' && pendingCheckout && boot.user && (
          <CheckoutView
            store={pendingCheckout.store}
            cart={pendingCheckout.cart}
            serviceFee={pendingCheckout.serviceFee}
            countries={boot.countries}
            currencies={boot.currencies}
            selectedCountry={selectedCountry}
            user={boot.user}
            settings={boot.settings}
            stripeConfigured={boot.providers.stripeConfigured}
            onBack={() => setRoute('store')}
            onOrderCreated={(order: OrderDetail) => {
              setPendingCheckout(null);
              setActiveOrderRef(order.orderRef);
              setStripeSessionId('');
              setRoute('order');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {route === 'order' && activeOrderRef && boot.user && (
          <OrderDetailView
            orderRef={activeOrderRef}
            stripeSessionId={stripeSessionId}
            settings={boot.settings}
            currencies={boot.currencies}
            stripeConfigured={boot.providers.stripeConfigured}
            onBack={() => {
              setStripeSessionId('');
              setRoute(boot.user?.role === 'admin' ? 'admin' : 'account');
            }}
          />
        )}

        {route === 'auth' && (
          <AuthScreen
            initialMode={authMode}
            needsAdminSetup={boot.needsAdminSetup}
            countries={boot.countries}
            selectedCountry={selectedCountry}
            contextMessage={authContextMsg}
            onSuccess={handleAuthSuccess}
            onCancel={() => setRoute('home')}
          />
        )}

        {route === 'account' && boot.user && (
          <CustomerDashboard
            user={boot.user}
            countries={boot.countries}
            currencies={boot.currencies}
            onUserUpdated={(updated) => setBoot((prev) => (prev ? { ...prev, user: updated } : prev))}
            onOpenOrder={(ref) => {
              setActiveOrderRef(ref);
              setStripeSessionId('');
              setRoute('order');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onExploreStores={() => handleNavigate('home', 'stores')}
            onLogout={() => void handleLogout()}
          />
        )}

        {route === 'admin' && boot.user?.role === 'admin' && (
          <AdminDashboard
            user={boot.user}
            currencies={boot.currencies}
            onSettingsUpdated={() => void loadBootstrap()}
            onLogout={() => void handleLogout()}
          />
        )}
      </div>
    </div>
  );
}
