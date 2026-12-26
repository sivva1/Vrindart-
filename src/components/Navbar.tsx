import { useState, useEffect } from 'react';
import { Menu, Search, ShieldCheck, ShoppingBag, User as UserIcon, Video, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';
import { IndiaPostLogo, IndiaPostPickupNotice, UnboxingVideoNotice } from './DeliveryBadges';

export function Navbar() {
  const {
    route,
    navigate,
    user,
    isAdmin,
    myCreatorProfile,
    cartCount,
    setDrawerOpen,
    searchOpen,
    setSearchOpen,
    products,
  } = useStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setMobileMenuOpen(false);
        setPolicyModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSearchOpen]);

  const filteredSearch = searchTerm.trim()
    ? products.filter(
        (p) =>
          p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.artisanOrigin.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : products.slice(0, 4);

  const linkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 underline-offset-8 ${
      active
        ? 'text-[#0D261F] underline decoration-[#C5A059] decoration-2'
        : 'text-[#47423B] hover:text-[#0D261F] hover:underline hover:decoration-[#C5A059]/60'
    }`;

  return (
    <>
      <div className="bg-[#0D261F] text-[#FAF7F2] border-b border-[#C5A059]/30 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Video className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
            <p className="truncate">
              <strong className="text-[#FDE68A]">Unboxing Video Mandatory:</strong> Product damage
              refund / replacement is valid <strong>only</strong> with an uncut opening video.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-[#D5CFC4]">
              India Post ₹80 (Collect at Post Office if undelivered) · Courier ₹120
            </span>
            <button
              type="button"
              onClick={() => setPolicyModalOpen(true)}
              className="underline underline-offset-4 decoration-[#C5A059] text-[#FDE68A] hover:text-white font-medium whitespace-nowrap"
            >
              Read Policy
            </button>
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 backdrop-blur-md bg-[#FAF7F2]/90 border-b border-black/8 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark + Monogram */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate({ page: 'home' });
            }}
            className="inline-flex items-center gap-2.5 font-serif text-2xl font-semibold tracking-tight text-[#0D261F] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0D261F]"
          >
            <img
              src="/icon-192x192.png"
              alt="Vrindart Studio monogram"
              width={32}
              height={32}
              decoding="async"
              className="w-8 h-8 object-cover border border-[#C5A059]/40 bg-[#FAF7F2]"
            />
            <span>Vrindart</span>
          </a>

          {/* Zone 2: Semantic Crawl-Friendly Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 lg:gap-7">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'home' });
              }}
              className={linkClass(route.page === 'home')}
            >
              Home
            </a>
            <a
              href="/shop"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'shop' });
              }}
              className={linkClass(route.page === 'shop')}
            >
              Collection
            </a>
            <a
              href="/creators"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'creators' });
              }}
              className={linkClass(route.page === 'creators' || route.page === 'creator')}
            >
              Creators
            </a>
            <a
              href={myCreatorProfile ? '/creator-dashboard' : '/sell'}
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: myCreatorProfile ? 'creator-dashboard' : 'sell' });
              }}
              className={linkClass(
                route.page === 'sell' || route.page === 'creator-dashboard'
              )}
            >
              {myCreatorProfile ? 'Creator Studio' : 'Sell'}
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'about' });
              }}
              className={linkClass(route.page === 'about')}
            >
              About
            </a>
            <a
              href="/faq"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'faq' });
              }}
              className={linkClass(route.page === 'faq')}
            >
              FAQ
            </a>
            <a
              href="/cart"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'cart' });
              }}
              className={linkClass(route.page === 'cart')}
            >
              Checkout
            </a>
            <a
              href="/auth"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'auth' });
              }}
              className={linkClass(route.page === 'auth')}
            >
              {user ? 'Account' : 'Sign In'}
            </a>
            {isAdmin && (
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ page: 'admin' });
                }}
                className={linkClass(route.page === 'admin')}
              >
                Studio Admin
              </a>
            )}
          </nav>

          {/* Zone 3: Primary Action Cluster */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search collection"
              className="p-2.5 text-[#1C1A17] hover:text-[#0D261F] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#C5A059]" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden p-2 text-[#1C1A17]"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-[#0D261F]/40 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-72 max-w-[85vw] bg-[#FAF7F2] h-full p-6 flex flex-col justify-between border-r border-black/10">
            <div>
              <div className="flex items-center justify-between pb-5 border-b border-black/8">
                <span className="inline-flex items-center gap-2 font-serif text-xl font-semibold text-[#0D261F]">
                  <img
                    src="/icon-192x192.png"
                    alt="Vrindart monogram"
                    width={28}
                    height={28}
                    decoding="async"
                    className="w-7 h-7 object-cover border border-[#C5A059]/40 bg-[#FAF7F2]"
                  />
                  <span>Vrindart</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 text-[#5C574F]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav aria-label="Mobile navigation" className="mt-6 flex flex-col gap-4">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: 'home' });
                  }}
                  className="text-left text-base font-medium text-[#1C1A17] py-1.5"
                >
                  Home
                </a>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: 'shop' });
                  }}
                  className="text-left text-base font-medium text-[#1C1A17] py-1.5"
                >
                  Collection
                </a>
                <a
                  href="/creators"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: 'creators' });
                  }}
                  className="text-left text-base font-medium text-[#1C1A17] py-1.5"
                >
                  Discover Creators
                </a>
                <a
                  href={myCreatorProfile ? '/creator-dashboard' : '/sell'}
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: myCreatorProfile ? 'creator-dashboard' : 'sell' });
                  }}
                  className="text-left text-base font-medium text-[#0D261F] py-1.5"
                >
                  {myCreatorProfile ? 'Creator Studio' : 'Sell on Vrindart'}
                </a>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: 'about' });
                  }}
                  className="text-left text-base font-medium text-[#1C1A17] py-1.5"
                >
                  About Studio
                </a>
                <a
                  href="/faq"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: 'faq' });
                  }}
                  className="text-left text-base font-medium text-[#1C1A17] py-1.5"
                >
                  FAQ
                </a>
                <a
                  href="/cart"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: 'cart' });
                  }}
                  className="text-left text-base font-medium text-[#1C1A17] py-1.5"
                >
                  Checkout
                </a>
                <a
                  href="/auth"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    navigate({ page: 'auth' });
                  }}
                  className="text-left text-base font-medium text-[#1C1A17] py-1.5 inline-flex items-center gap-2"
                >
                  <UserIcon className="w-4 h-4 text-[#C5A059]" />
                  <span>{user ? 'My Account' : 'Sign In'}</span>
                </a>
                {isAdmin && (
                  <a
                    href="/admin"
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileMenuOpen(false);
                      navigate({ page: 'admin' });
                    }}
                    className="text-left text-base font-medium text-[#0D261F] py-1.5"
                  >
                    Studio Admin
                  </a>
                )}
              </nav>
            </div>
            <p className="text-xs text-[#6B655C]">Muzaffarnagar, UP Atelier · vrindart.in</p>
          </div>
        </div>
      )}

      {/* Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4">
          <div
            onClick={() => setSearchOpen(false)}
            className="fixed inset-0 bg-[#0D261F]/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-xl bg-[#FAF7F2] border border-black/10 shadow-2xl p-6">
            <div className="flex items-center gap-3 pb-4 border-b border-black/10">
              <Search className="w-4 h-4 text-[#6B655C] shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search white cement idols, elephants, brass urlis..."
                className="w-full bg-transparent text-sm text-[#1C1A17] placeholder:text-[#8E887E] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-1 text-[#5C574F] hover:text-[#1C1A17]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 divide-y divide-black/6 max-h-80 overflow-y-auto">
              {filteredSearch.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#6B655C]">
                  No pieces matched “{searchTerm}”.
                </p>
              ) : (
                filteredSearch.map((item) => (
                  <a
                    key={item.id}
                    href={`/product?id=${encodeURIComponent(item.id)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      setSearchOpen(false);
                      setSearchTerm('');
                      navigate({ page: 'product', id: item.id });
                    }}
                    className="w-full py-3 flex items-center gap-4 text-left hover:bg-[#F2ECE1]/60 px-2 transition-colors"
                  >
                    <img
                      src={item.imageUrl}
                      alt={`${item.title} by Vrindart`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="w-12 h-12 object-cover bg-[#F2ECE1] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-serif text-sm font-medium text-[#1C1A17] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#6B655C] truncate">
                        {item.category} · {item.artisanOrigin}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#1C1A17] tabular-nums shrink-0">
                      {formatINR(item.price)}
                    </span>
                  </a>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unboxing Refund & Delivery Policy Modal */}
      {policyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setPolicyModalOpen(false)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-lg bg-[#FAF7F2] border border-black/15 p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-black/10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#8E6F36]">
                  Patron Protection & Shipping Rules
                </p>
                <h2 className="font-serif text-2xl font-medium text-[#1C1A17] mt-0.5">
                  Unboxing Video & Delivery Policy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                aria-label="Close policy modal"
                className="p-1.5 text-[#5C574F] hover:text-[#1C1A17]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <UnboxingVideoNotice />

            <div className="bg-white border border-black/8 p-4 space-y-2 text-xs text-[#47423B]">
              <p className="font-semibold text-[#1C1A17] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                <span>3 Steps for Smooth Damage Claims</span>
              </p>
              <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                <li>Start recording before breaking the outer tape or postal seal.</li>
                <li>Show the printed shipping label and all 6 sides of the box clearly.</li>
                <li>
                  Email the uncut video within 48 hours of delivery to{' '}
                  <a href="mailto:support@vrindart.in" className="text-[#0D261F] underline">
                    support@vrindart.in
                  </a>
                  .
                </li>
              </ol>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1C1A17]">
                  Delivery Partners (Pan-India)
                </span>
                <IndiaPostLogo compact />
              </div>
              <IndiaPostPickupNotice />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30]"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
