import { useMemo, useState } from 'react';
import { BadgeCheck, MapPin, Search, Sparkles, Store, Users } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function CreatorsDirectoryPage() {
  const { approvedCreators, products, navigate, marketplaceSettings } = useStore();
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('All');

  const states = useMemo(() => {
    const set = new Set<string>(['Uttar Pradesh']);
    for (const c of approvedCreators) {
      if (c.state) set.add(c.state);
    }
    return ['All', ...Array.from(set).sort()];
  }, [approvedCreators]);

  const flagshipProductCount = useMemo(
    () => products.filter((p) => !p.creatorId).length,
    [products]
  );

  const filteredCreators = useMemo(() => {
    const term = search.trim().toLowerCase();
    return approvedCreators.filter((c) => {
      if (stateFilter !== 'All' && c.state !== stateFilter) return false;
      if (!term) return true;
      return [c.storeName, c.tagline, c.craftSpecialty, c.city, c.state]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [approvedCreators, search, stateFilter]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/8">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#8E6F36]">
            Independent Makers &amp; Home Studios
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium text-[#1C1A17]">
            Discover Vrindart Creators
          </h1>
          <p className="text-sm text-[#5C574F] leading-relaxed">
            Every storefront on Vrindart is verified for authentic handmade craft. Explore maker
            stories, follow studios you love, or request custom made-to-order creations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ page: 'sell' })}
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors whitespace-nowrap self-start md:self-auto"
        >
          <Store className="w-4 h-4 text-[#C5A059]" />
          <span>Open Your Free Store ({marketplaceSettings.defaultCommissionPercent}% fee)</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#787269] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search creators, crafts, or cities..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
          />
        </div>
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          aria-label="Filter creators by state"
          className="px-4 py-2.5 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
        >
          {states.map((st) => (
            <option key={st} value={st}>
              {st === 'All' ? 'All States' : st}
            </option>
          ))}
        </select>
      </div>

      {/* Official Flagship Store */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {(stateFilter === 'All' || stateFilter === 'Uttar Pradesh') &&
          (!search.trim() ||
            'vrindart studio muzaffarnagar white cement idols flagship'
              .includes(search.trim().toLowerCase())) && (
            <article className="bg-white border border-[#C5A059]/40 p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src="/icon-192x192.png"
                      alt="Vrindart Studio"
                      className="w-14 h-14 object-cover border border-[#C5A059]/40 bg-[#FAF7F2]"
                    />
                    <div>
                      <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                        Vrindart Studio
                      </h2>
                      <p className="text-xs text-[#6B655C] inline-flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        <span>Muzaffarnagar, Uttar Pradesh</span>
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#0D261F] text-[#C5A059] text-[10px] font-semibold uppercase tracking-wider shrink-0">
                    <BadgeCheck className="w-3 h-3" />
                    <span>Flagship</span>
                  </span>
                </div>
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#8E6F36]">
                  Pure White Cement Idols &amp; Sacred Decor
                </p>
                <p className="text-sm text-[#5C574F] leading-relaxed">
                  Our founding Muzaffarnagar workshop crafting small-batch Ganesh-Lakshmi idols,
                  elephant decor, brass urlis, and Pichwai artworks—trusted in 150+ homes offline.
                </p>
              </div>
              <div className="pt-4 border-t border-black/8 flex items-center justify-between text-xs">
                <span className="text-[#5C574F] tabular-nums">
                  {flagshipProductCount} handcrafted pieces
                </span>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'creator', slug: 'vrindart-studio' })}
                  className="font-semibold text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
                >
                  Visit Storefront
                </button>
              </div>
            </article>
          )}

        {filteredCreators.map((creator) => {
          const itemCount = products.filter((p) => p.creatorId === creator.id).length;
          return (
            <article
              key={creator.id}
              className="bg-white border border-black/8 p-6 flex flex-col justify-between gap-5 hover:border-[#0D261F]/40 transition-colors"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {creator.logoUrl ? (
                      <img
                        src={creator.logoUrl}
                        alt={creator.storeName}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 object-cover bg-[#F2ECE1] border border-black/10 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 bg-[#0D261F] text-[#C5A059] font-serif text-xl font-semibold flex items-center justify-center shrink-0">
                        {creator.storeName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="font-serif text-xl font-medium text-[#1C1A17] truncate">
                        {creator.storeName}
                      </h2>
                      <p className="text-xs text-[#6B655C] inline-flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>
                          {creator.city}, {creator.state}
                        </span>
                      </p>
                    </div>
                  </div>
                  {creator.isHandmadeVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#F2ECE1] text-[#0D261F] text-[10px] font-semibold uppercase tracking-wider shrink-0">
                      <Sparkles className="w-3 h-3 text-[#C5A059]" />
                      <span>Handmade</span>
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#8E6F36]">
                  {creator.craftSpecialty}
                </p>
                <p className="text-sm text-[#5C574F] leading-relaxed line-clamp-3">
                  {creator.tagline} — {creator.bio}
                </p>
              </div>
              <div className="pt-4 border-t border-black/8 flex items-center justify-between text-xs">
                <span className="text-[#5C574F] inline-flex items-center gap-2 tabular-nums">
                  <span>{itemCount} pieces</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {creator.followersCount || 0}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'creator', slug: creator.storeSlug })}
                  className="font-semibold text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
                >
                  Visit Storefront
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {approvedCreators.length === 0 && (
        <div className="bg-[#FAF7F2] border border-black/10 p-8 text-center space-y-3">
          <p className="font-serif text-xl text-[#1C1A17]">
            Inviting India’s first wave of independent handmade creators
          </p>
          <p className="text-sm text-[#5C574F] max-w-xl mx-auto">
            Applications are open with ₹0 joining fee and free product listings. Every new creator
            is manually reviewed by Vrindart before going live.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'sell' })}
            className="px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors"
          >
            Apply as a Creator
          </button>
        </div>
      )}
    </main>
  );
}
