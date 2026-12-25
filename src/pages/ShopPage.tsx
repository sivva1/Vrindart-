import { useMemo, useState, useEffect } from 'react';
import { Heart, Search, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { IndiaPostLogo, UnboxingVideoNotice } from '../components/DeliveryBadges';
import { getProductDiscount } from '../lib/format';
import { PRODUCT_CATEGORIES } from '../types';

type SortOption = 'featured' | 'discount-desc' | 'price-asc' | 'price-desc';

export function ShopPage({
  initialCategory,
  initialQuery,
}: {
  initialCategory?: string;
  initialQuery?: string;
}) {
  const { products, productsLoading, savedIds, navigate } = useStore();
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'All');
  const [searchQuery, setSearchQuery] = useState(initialQuery || '');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onOfferOnly, setOnOfferOnly] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategory || 'All');
  }, [initialCategory]);

  useEffect(() => {
    if (typeof initialQuery === 'string') {
      setSearchQuery(initialQuery);
    }
  }, [initialQuery]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((item) => {
      const matchesCategory =
        selectedCategory === 'All'
          ? true
          : selectedCategory === 'Saved'
          ? savedIds.includes(item.id)
          : item.category === selectedCategory;
      const matchesStock = !inStockOnly || item.stock > 0;
      const matchesOffer = !onOfferOnly || getProductDiscount(item).hasDiscount;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.artisanOrigin.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCategory && matchesStock && matchesOffer && matchesQuery;
    });

    if (sortBy === 'discount-desc') {
      return [...list].sort(
        (a, b) => getProductDiscount(b).discountPercent - getProductDiscount(a).discountPercent
      );
    }
    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, searchQuery, selectedCategory, sortBy, savedIds, inStockOnly, onOfferOnly]);

  const categories = ['All', ...PRODUCT_CATEGORIES];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16">
      <div className="pb-8 border-b border-black/8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36] mb-2">
            Vrindart Catalog
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17]">
            {selectedCategory === 'All'
              ? 'All Handcrafted Editions'
              : selectedCategory === 'Saved'
              ? 'Your Saved Shortlist'
              : selectedCategory}
          </h1>
        </div>
        <p className="text-sm text-[#5C574F] tabular-nums">
          {filteredProducts.length} {filteredProducts.length === 1 ? 'piece' : 'pieces'} available
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-black/8">
        <nav aria-label="Category filter" className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            const href = cat === 'All' ? '/shop' : `/shop?category=${encodeURIComponent(cat)}`;
            return (
              <a
                key={cat}
                href={href}
                onClick={(e) => {
                  e.preventDefault();
                  setSelectedCategory(cat);
                  navigate({ page: 'shop', category: cat === 'All' ? undefined : cat });
                }}
                className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                    : 'bg-white text-[#47423B] border-black/10 hover:border-[#0D261F]'
                }`}
              >
                {cat}
              </a>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedCategory('Saved')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
              selectedCategory === 'Saved'
                ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                : 'bg-white text-[#47423B] border-black/10 hover:border-[#0D261F]'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${
                selectedCategory === 'Saved' ? 'fill-[#C5A059] text-[#C5A059]' : 'text-[#C5A059]'
              }`}
            />
            <span className="tabular-nums">Saved ({savedIds.length})</span>
          </button>
        </nav>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-black/12 text-xs text-[#47423B] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#0D261F]"
            />
            <span>Ready to Ship</span>
          </label>

          <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-black/12 text-xs text-[#47423B] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={onOfferOnly}
              onChange={(e) => setOnOfferOnly(e.target.checked)}
              className="accent-[#0D261F]"
            />
            <span>On Offer</span>
          </label>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-[#787269] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search editions or craft..."
              aria-label="Search catalog"
              className="w-full pl-9 pr-3 py-2 bg-white border border-black/12 text-sm text-[#1C1A17] placeholder:text-[#8E887E] focus:outline-none focus:border-[#0D261F]"
            />
          </div>

          <div className="inline-flex items-center gap-2 bg-white border border-black/12 px-3 py-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#6B655C]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="bg-transparent text-xs font-medium text-[#1C1A17] focus:outline-none"
            >
              <option value="featured">Curated Order</option>
              <option value="discount-desc">Discount: High to Low</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Policy & Delivery Notice Strip */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8">
          <UnboxingVideoNotice variant="compact" />
        </div>
        <div className="lg:col-span-4 bg-white border border-black/8 p-3.5 flex items-center justify-between gap-3 text-xs text-[#47423B]">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#1C1A17]">India Post ₹80 · Courier ₹120</p>
            <p className="text-[11px] text-[#5C574F]">
              Collect from nearest Post Office if doorstep delivery is missed.
            </p>
          </div>
          <IndiaPostLogo compact />
        </div>
      </div>

      {/* Product Grid or Skeletons */}
      <div className="pt-8">
        {productsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="bg-white border border-black/6 p-0">
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-28 skeleton-shimmer" />
                  <div className="h-5 w-48 skeleton-shimmer" />
                  <div className="h-4 w-24 skeleton-shimmer mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-20 text-center bg-white border border-black/6 px-6">
            <p className="font-serif text-2xl text-[#1C1A17] mb-2">
              {selectedCategory === 'Saved'
                ? 'Your saved shortlist is empty'
                : 'No pieces matched your selection'}
            </p>
            <p className="text-sm text-[#5C574F] mb-6">
              {selectedCategory === 'Saved'
                ? 'Tap the heart icon on any idol or decor piece to shortlist it for comparison.'
                : 'Try clearing your search filter or exploring all handcrafted categories.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
                setInStockOnly(false);
                setOnOfferOnly(false);
              }}
              className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
            >
              Browse All Editions
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
