import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { KardivoLogo } from './BrandMark';
import type { PublicUser } from '../types';

export type ActiveRoute = 'home' | 'store' | 'checkout' | 'order' | 'account' | 'admin' | 'auth';

interface NavbarProps {
  user: PublicUser | null;
  route: ActiveRoute;
  announcement?: string;
  onNavigate: (route: ActiveRoute, sectionId?: string) => void;
  onPrimaryAction: () => void;
}

export function Navbar({ user, route, announcement, onNavigate, onPrimaryAction }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = (active = false) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
      active
        ? 'text-slate-900 underline underline-offset-8 decoration-slate-900'
        : 'text-slate-600 hover:text-slate-900'
    }`;

  const go = (target: ActiveRoute, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(target, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-sm border-b border-slate-200">
      {announcement && (
        <div className="bg-[#0B1220] text-white text-xs text-center py-2 px-4 truncate">
          {announcement}
        </div>
      )}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="cursor-pointer min-w-0 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded"
          aria-label="KARDIVO Home"
        >
          <KardivoLogo size="md" />
        </button>

        {/* Zone 2: 4–5 clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          <button type="button" onClick={() => go('home', 'stores')} className={navLinkClass(route === 'store')}>
            Stores
          </button>
          <button type="button" onClick={() => go('home', 'how-it-works')} className={navLinkClass(false)}>
            How It Works
          </button>
          <button type="button" onClick={() => go('home', 'faq')} className={navLinkClass(false)}>
            FAQ
          </button>
          <button type="button" onClick={() => go('home', 'support')} className={navLinkClass(false)}>
            Support
          </button>
          <button
            type="button"
            onClick={() => go(user?.role === 'admin' ? 'admin' : 'auth', user?.role === 'admin' ? undefined : 'admin')}
            className={navLinkClass(route === 'admin')}
          >
            Admin
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="hidden md:flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-5 py-2.5 text-sm font-medium bg-[#0B1220] text-white hover:bg-slate-800 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user ? (user.role === 'admin' ? 'Admin Console' : 'My Account') : 'Get a Gift Card'}
          </button>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2 text-slate-700 hover:text-slate-900 shrink-0"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <button type="button" onClick={() => go('home', 'stores')} className="block w-full text-left py-2.5 text-sm font-medium text-slate-800">
            Stores
          </button>
          <button type="button" onClick={() => go('home', 'how-it-works')} className="block w-full text-left py-2.5 text-sm font-medium text-slate-800">
            How It Works
          </button>
          <button type="button" onClick={() => go('home', 'faq')} className="block w-full text-left py-2.5 text-sm font-medium text-slate-800">
            FAQ
          </button>
          <button type="button" onClick={() => go('home', 'support')} className="block w-full text-left py-2.5 text-sm font-medium text-slate-800">
            Support
          </button>
          <button
            type="button"
            onClick={() => go(user?.role === 'admin' ? 'admin' : 'auth', user?.role === 'admin' ? undefined : 'admin')}
            className="block w-full text-left py-2.5 text-sm font-medium text-slate-800"
          >
            Admin
          </button>
          <div className="pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onPrimaryAction();
              }}
              className="w-full py-3 text-sm font-medium bg-[#0B1220] text-white"
            >
              {user ? (user.role === 'admin' ? 'Admin Console' : 'My Account') : 'Get a Gift Card'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
