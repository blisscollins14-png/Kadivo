import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Globe,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Mail,
  Sparkles,
  FolderArchive,
  Landmark,
} from 'lucide-react';
import { KardivoLogo, StoreBrandGlyph, StoreVisualFrame } from './BrandMark';
import { apiFetch } from '../lib/api';
import type { CountryOption, PublicUser, SiteSettings, StorePublic } from '../types';

interface HomePageProps {
  settings: SiteSettings;
  stores: StorePublic[];
  countries: CountryOption[];
  selectedCountry: string;
  user: PublicUser | null;
  onSelectCountry: (isoCode: string) => void;
  onEnterStore: (slug: string) => void;
  onOpenAuth: (mode: 'login' | 'register' | 'admin') => void;
  onOpenAccount: () => void;
}

export function HomePage({
  settings,
  stores,
  countries,
  selectedCountry,
  user,
  onSelectCountry,
  onEnterStore,
  onOpenAuth,
  onOpenAccount,
}: HomePageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [supportForm, setSupportForm] = useState({
    guestName: user?.fullName || '',
    guestEmail: user?.email || '',
    orderRef: '',
    category: 'General Inquiry',
    subject: '',
    message: '',
  });
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportMsg, setSupportMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedCountryObj = countries.find((c) => c.isoCode === selectedCountry);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const s of stores) {
      if (s.category) unique.add(s.category);
    }
    return ['All', ...Array.from(unique)];
  }, [stores]);

  const filteredStores = useMemo(() => {
    if (selectedCategory === 'All') return stores;
    return stores.filter((s) => s.category === selectedCategory);
  }, [stores, selectedCategory]);

  async function handleSupportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSupportMsg(null);
    setSupportBusy(true);
    try {
      const res = await apiFetch<{ ticket: { ticket_ref: string } }>('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify(supportForm),
      });
      setSupportMsg({
        type: 'ok',
        text: `Support request received (${res.ticket.ticket_ref}). Our team will review and respond promptly.`,
      });
      setSupportForm((prev) => ({ ...prev, orderRef: '', subject: '', message: '' }));
    } catch (err) {
      setSupportMsg({ type: 'err', text: err instanceof Error ? err.message : 'Unable to send support message.' });
    } finally {
      setSupportBusy(false);
    }
  }

  return (
    <div className="bg-white text-slate-900">
      {/* 1. HERO SECTION */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-slate-50 to-white overflow-x-clip">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 lg:py-16">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 min-w-0 flex flex-col justify-center">
              <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#9A6F2E] mb-4">
                {settings.brandSlogan}
              </p>
              <h1
                className="font-display font-semibold text-slate-900 tracking-tight leading-[1.08] max-w-xl break-words"
                style={{ fontSize: 'clamp(2rem, 4.2vw, 3.65rem)', textWrap: 'balance' }}
              >
                {settings.heroTitle}
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                {settings.heroSubtitle}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <a
                  href="#stores"
                  className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <span>{settings.heroPrimaryCta || 'Explore Stores'}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                {user ? (
                  <button
                    type="button"
                    onClick={onOpenAccount}
                    className="inline-flex items-center px-6 py-3.5 border border-slate-300 bg-white text-slate-900 text-sm font-medium hover:border-slate-900 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Go to Dashboard
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="inline-flex items-center px-6 py-3.5 border border-slate-300 bg-white text-slate-900 text-sm font-medium hover:border-slate-900 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Create Account
                  </button>
                )}
              </div>

              <div className="mt-7 pt-5 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span>7 Official Brand Stores</span>
                <span aria-hidden="true">·</span>
                <span>AI Receipt Verification</span>
                <span aria-hidden="true">·</span>
                <span>Instant ZIP Download</span>
              </div>
            </div>

            {/* Right: Authentic Gift-Card Storefront Visual Stack */}
            <div className="lg:col-span-6 min-w-0">
              <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3 sm:gap-3.5">
                {stores.slice(0, 4).map((store) => (
                  <button
                    key={store.id}
                    type="button"
                    onClick={() => onEnterStore(store.slug)}
                    className="group min-w-0 w-full text-left bg-white border border-slate-200 hover:border-slate-900 transition-all overflow-hidden cursor-pointer shadow-xs"
                  >
                    <StoreVisualFrame store={store} aspectClass="aspect-[16/10]" compact />
                    <div className="px-3 py-2.5 flex items-center justify-between gap-2 border-t border-slate-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <StoreBrandGlyph slug={store.slug} className="w-4 h-4 text-slate-800 shrink-0" />
                        <span className="text-xs font-semibold text-slate-900 truncate">{store.name}</span>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </button>
                ))}
              </div>
              <div className="mt-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 border border-slate-200 bg-white px-3.5 sm:px-4 py-3 text-xs text-slate-600">
                <div className="flex items-center gap-2 min-w-0">
                  <Landmark className="w-4 h-4 text-[#9A6F2E] shrink-0" />
                  <span className="break-words">
                    Bank transfer details appear privately when you check out.
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-emerald-700">AI Auto-Check</span>
              </div>
            </div>
          </div>

          {/* Country & Eligibility Strip below hero split */}
          <div className="mt-10 pt-7 border-t border-slate-200 grid sm:grid-cols-2 lg:grid-cols-4 gap-6 items-center">
            <div className="sm:col-span-2 lg:col-span-2 min-w-0">
              <label htmlFor="home-country-select" className="block text-xs font-medium text-slate-500 mb-2">
                Select Your Purchasing Country (Nigeria excluded)
              </label>
              <div className="flex items-center gap-2.5 min-w-0">
                <Globe className="w-4 h-4 text-slate-500 shrink-0" />
                <select
                  id="home-country-select"
                  value={selectedCountry}
                  onChange={(e) => onSelectCountry(e.target.value)}
                  className="min-w-0 flex-1 w-full max-w-sm border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {countries.map((c) => (
                    <option key={c.isoCode} value={c.isoCode}>
                      {c.name} ({c.currencyCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="border-t sm:border-t-0 sm:border-l border-slate-200 pt-4 sm:pt-0 sm:pl-6">
              <div className="text-xs text-slate-500">Minimum Order</div>
              <div className="mt-1 font-display text-lg font-semibold text-slate-900 tabular-nums">
                {settings.minOrderQuantity} Gift Cards
              </div>
            </div>
            <div className="border-t lg:border-t-0 sm:border-l border-slate-200 pt-4 lg:pt-0 sm:pl-6">
              <div className="text-xs text-slate-500">Selected Market</div>
              <div className="mt-1 font-display text-lg font-semibold text-slate-900 truncate">
                {selectedCountryObj ? selectedCountryObj.name : 'International'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ALL GIFT-CARD STORES (No inventory codes or stock quantities on homepage!) */}
      <section id="stores" className="py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-medium tracking-[0.12em] uppercase text-[#9A6F2E]">
                Digital Gift-Card Shop
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
                Browse Official Gift-Card Stores
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 max-w-xl">
                Each brand has its own dedicated store shelf. Enter a store to view configured denominations, complete payment, verify instantly with AI, and download your cards as a ZIP.
              </p>
            </div>

            {/* Category filter tabs */}
            <div className="flex flex-wrap items-center gap-1 border border-slate-200 bg-slate-50 p-1 self-start lg:self-auto">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0B1220] text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredStores.map((store) => (
              <article
                key={store.id}
                className="group bg-white border border-slate-200 hover:border-slate-900 flex flex-col transition-all duration-200 hover:shadow-md"
              >
                <StoreVisualFrame store={store} aspectClass="aspect-[16/10]" />
                <div className="p-6 flex flex-col flex-1 border-t border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <StoreBrandGlyph slug={store.slug} className="w-4 h-4 text-slate-700" />
                      <span>{store.category}</span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      Digital Delivery
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-xl font-semibold text-slate-900">
                    {store.name}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed flex-1">
                    {store.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => onEnterStore(store.slug)}
                    className="mt-6 w-full py-3 px-4 bg-[#0B1220] text-white text-xs font-semibold tracking-[0.1em] uppercase hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>ENTER STORE</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section id="how-it-works" className="py-20 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-14">
            <p className="text-xs font-medium tracking-[0.12em] uppercase text-[#9A6F2E]">
              Fast Verified Delivery
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
              How KARDIVO Works
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Every order checks your payment receipt automatically before allocating real gift cards from inventory.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01.',
                title: 'Enter Store & Select Card',
                body: `Browse any of our 7 dedicated brand stores and select your preferred denominations (minimum ${settings.minOrderQuantity} cards per order).`,
              },
              {
                num: '02.',
                title: 'Complete Payment',
                body: 'Place your order to reveal the bank transfer details on your payment screen, or use configured card checkout.',
              },
              {
                num: '03.',
                title: 'Instant AI Receipt Check',
                body: 'Upload your transfer receipt. Our AI verifies the bank, account number, amount, status, and authenticity immediately.',
              },
              {
                num: '04.',
                title: 'Download Your ZIP',
                body: 'Once verified, KARDIVO allocates your unused cards, displays clean unwatermarked artwork, codes, and a one-click ZIP download.',
              },
            ].map((step) => (
              <div key={step.num} className="pt-6 border-t border-slate-900">
                <div className="font-mono text-sm font-semibold text-[#9A6F2E] tabular-nums">{step.num}</div>
                <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. WHY CHOOSE KARDIVO & CUSTOMER BENEFITS */}
      <section className="py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-medium tracking-[0.12em] uppercase text-[#9A6F2E]">
                  Why Choose KARDIVO
                </p>
                <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
                  Built like a real gift-card store, verified end to end.
                </h2>
                <p className="mt-4 text-base text-slate-600 leading-relaxed">
                  No fabricated stock counters, no invented exchange rates, and no fake approvals. Every card delivered comes directly from locked, single-use inventory.
                </p>
              </div>
              <div className="overflow-hidden border border-slate-200">
                <img
                  src="/src/assets/images/hero_kardivo_marketplace_1798831727683.jpg"
                  alt="KARDIVO international digital gift card collection"
                  referrerPolicy="no-referrer"
                  className="w-full h-56 object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-x-10 gap-y-8">
              {[
                {
                  icon: Sparkles,
                  title: 'AI-Assisted Instant Verification',
                  desc: 'Uploaded receipts are inspected server-side for account number, amount, successful status, and tampering before releasing cards.',
                },
                {
                  icon: FolderArchive,
                  title: 'One-Click ZIP Download',
                  desc: 'Download all allocated gift cards, original uploaded artwork or PDFs, and redemption details together in a single ZIP archive.',
                },
                {
                  icon: Lock,
                  title: 'Single-Use Inventory Lock',
                  desc: 'Atomic database transactions guarantee no two customers can ever receive the same gift-card code or PIN.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Clean Original Card Assets',
                  desc: 'Every delivered gift card image or PDF appears clean with zero watermarks or text written across your purchased card.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Separate Brand Shelves',
                  desc: 'Apple, PlayStation, Steam, Amazon, Google Play, Razer Gold, and Xbox are strictly organized into their own stores.',
                },
                {
                  icon: Globe,
                  title: 'International Account Vault',
                  desc: 'Access order history, copy codes and PINs, and re-download your purchased cards anytime from your private dashboard.',
                },
              ].map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <div key={benefit.title} className="pb-6 border-b border-slate-200">
                    <Icon className="w-5 h-5 text-slate-900" />
                    <h3 className="mt-3 font-display text-base font-semibold text-slate-900">{benefit.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{benefit.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. FAQ */}
      <section id="faq" className="py-20 bg-slate-50 border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-12">
            <p className="text-xs font-medium tracking-[0.12em] uppercase text-[#9A6F2E]">
              Questions & Clarity
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
            {settings.faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <span className="font-display text-base sm:text-lg font-medium text-slate-900">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-6 text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. CUSTOMER SUPPORT */}
      <section id="support" className="py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium tracking-[0.12em] uppercase text-[#9A6F2E]">
                Customer Support
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900">
                Need assistance with an order or payment?
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
                Submit a direct support ticket and our team will review your question from the internal support queue.
              </p>
              <div className="mt-8 space-y-4 text-sm text-slate-700 border-t border-slate-200 pt-6">
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-slate-900">{settings.supportEmail}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{settings.supportHours}</div>
                  </div>
                </div>
                <p className="text-xs text-slate-500">{settings.supportNote}</p>
              </div>
            </div>

            <form onSubmit={handleSupportSubmit} className="lg:col-span-7 bg-slate-50 border border-slate-200 p-6 sm:p-8 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                {!user && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
                      <input
                        type="text"
                        required
                        value={supportForm.guestName}
                        onChange={(e) => setSupportForm({ ...supportForm, guestName: e.target.value })}
                        className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                        placeholder="Your name"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
                      <input
                        type="email"
                        required
                        value={supportForm.guestEmail}
                        onChange={(e) => setSupportForm({ ...supportForm, guestEmail: e.target.value })}
                        className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                        placeholder="you@example.com"
                      />
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Topic</label>
                  <select
                    value={supportForm.category}
                    onChange={(e) => setSupportForm({ ...supportForm, category: e.target.value })}
                    className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    <option>General Inquiry</option>
                    <option>Order Issue</option>
                    <option>Payment Problem</option>
                    <option>Missing Gift Card</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Order Reference (optional)</label>
                  <input
                    type="text"
                    value={supportForm.orderRef}
                    onChange={(e) => setSupportForm({ ...supportForm, orderRef: e.target.value })}
                    className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:border-slate-900 focus:outline-none"
                    placeholder="KDV-..."
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject</label>
                <input
                  type="text"
                  required
                  value={supportForm.subject}
                  onChange={(e) => setSupportForm({ ...supportForm, subject: e.target.value })}
                  className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  placeholder="How can we help?"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Message</label>
                <textarea
                  rows={4}
                  required
                  value={supportForm.message}
                  onChange={(e) => setSupportForm({ ...supportForm, message: e.target.value })}
                  className="w-full border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  placeholder="Include relevant details so we can resolve your request swiftly."
                />
              </div>
              {supportMsg && (
                <div
                  className={`text-sm p-3 border ${
                    supportMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {supportMsg.text}
                </div>
              )}
              <button
                type="submit"
                disabled={supportBusy}
                className="px-6 py-3 bg-[#0B1220] text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {supportBusy ? 'Submitting...' : 'Submit Support Request'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 7. FOOTER */}
      <footer className="bg-[#0B1220] text-slate-300 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-slate-800">
            <div>
              <KardivoLogo dark size="md" />
              <p className="mt-3 text-sm text-slate-400">{settings.brandSlogan}</p>
              <p className="mt-4 text-xs text-slate-500 leading-relaxed">
                International digital gift card marketplace serving eligible countries worldwide. Nigeria is excluded from checkout eligibility.
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Stores</h3>
              <ul className="space-y-2 text-sm">
                {stores.slice(0, 7).map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => onEnterStore(s.slug)}
                      className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      {s.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Platform</h3>
              <ul className="space-y-2 text-sm">
                <li><a href="#how-it-works" className="text-slate-400 hover:text-white">How It Works</a></li>
                <li><a href="#faq" className="text-slate-400 hover:text-white">Frequently Asked Questions</a></li>
                <li><a href="#support" className="text-slate-400 hover:text-white">Customer Support</a></li>
                <li>
                  <button type="button" onClick={() => onOpenAuth('login')} className="text-slate-400 hover:text-white cursor-pointer">
                    Customer Sign In
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenAuth('admin')} className="text-slate-400 hover:text-white cursor-pointer">
                    Administrator Portal
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">Support</h3>
              <p className="text-sm text-slate-400">{settings.supportEmail}</p>
              <p className="mt-1 text-xs text-slate-500">{settings.supportHours}</p>
              <p className="mt-3 text-xs text-slate-500">
                Payment transfer details are shown only during checkout.
              </p>
            </div>
          </div>
          <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} KARDIVO. All rights reserved.</span>
            <span>Give More. Experience More.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
