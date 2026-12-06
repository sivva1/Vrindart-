import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { VRINDART_FAQ_ITEMS } from '../components/SeoHead';
import type { ProductCategory } from '../types';

const CATEGORY_TILES: {
  category: ProductCategory;
  note: string;
  image: string;
}[] = [
  {
    category: 'White Cement Idols',
    note: 'Hand-cast 8.5 cm Ganesh & Lakshmi devotional sets',
    image: '/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg',
  },
  {
    category: 'Cement Decor',
    note: 'Alabaster white cement elephant pairs with gold work',
    image: '/assets/aistudio/IMG_7948_8f0166e9.JPG',
  },
  {
    category: 'Sacred Brass',
    note: 'Hand-forged urlis & architectural wall reliefs',
    image: '/src/assets/images/product_brass_lotus_urli_1795742203090.jpg',
  },
  {
    category: 'Spiritual Art',
    note: 'Mineral pigment & 24k gold-leaf Pichwai works',
    image: '/src/assets/images/product_pichwai_gold_canvas_1795742203255.jpg',
  },
];

export function HomePage() {
  const { navigate, products } = useStore();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const featuredProducts = products.filter((p) => p.featured).slice(0, 3);
  const displayProducts =
    featuredProducts.length >= 3 ? featuredProducts : products.slice(0, 3);

  return (
    <main>
      {/* Section 1: Editorial Split Hero */}
      <section className="border-b border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between py-2 lg:py-6">
              <div>
                <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#8E6F36] mb-5">
                  Vrindart Studio · Muzaffarnagar, Uttar Pradesh
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl xl:text-[56px] font-medium text-[#1C1A17] leading-[1.08] tracking-tight text-balance">
                  Sacred Form, Shaped in White Cement
                </h1>
                <p className="mt-6 text-base text-[#5C574F] leading-relaxed max-w-md">
                  Hand-cast pure white cement idols, raw matte sculptures, and gold-accented
                  elephant decor—crafted in Muzaffarnagar, Uttar Pradesh in small studio batches and
                  packed in cushioned boxes.
                </p>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-5">
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop' });
                  }}
                  className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Explore Collection</span>
                  <ArrowRight className="w-4 h-4 text-[#C5A059]" />
                </a>
                <a
                  href="/shop?category=White%20Cement%20Idols"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop', category: 'White Cement Idols' });
                  }}
                  className="text-sm font-medium text-[#1C1A17] underline underline-offset-8 decoration-[#C5A059] hover:text-[#0D261F] transition-colors whitespace-nowrap shrink-0"
                >
                  Shop White Cement Idols
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative h-full min-h-[300px] lg:min-h-[500px] overflow-hidden bg-white border border-black/6">
                <img
                  src="/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg"
                  alt="Vrindart handcrafted white cement Ganesh and Lakshmi idol pair"
                  referrerPolicy="no-referrer"
                  className="w-full h-full lg:h-full object-contain sm:object-cover"
                />
              </div>
            </div>
          </div>

          {/* Provenance Strip */}
          <div className="mt-12 pt-8 border-t border-black/8 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-serif text-base font-medium text-[#1C1A17]">Fine White Cement</p>
              <p className="text-xs text-[#6B655C] mt-1">High-density cast for crisp 8.5 cm detail</p>
            </div>
            <div>
              <p className="font-serif text-base font-medium text-[#1C1A17]">Hand-Painted Finish</p>
              <p className="text-xs text-[#6B655C] mt-1">Vibrant festive & raw unpainted editions</p>
            </div>
            <div>
              <p className="font-serif text-base font-medium text-[#1C1A17]">Safe Divider Packing</p>
              <p className="text-xs text-[#6B655C] mt-1">Compact 10 × 8 × 6 cm bubble-wrapped box</p>
            </div>
            <div>
              <p className="font-serif text-base font-medium text-[#1C1A17]">Complimentary Delivery</p>
              <p className="text-xs text-[#6B655C] mt-1">₹0 delivery across India, insured transit</p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Curated Rooms Bento & Featured Pieces */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 lg:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36] mb-2">
              Curated Editions
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17] text-balance">
              White Cement Idols & Studio Decor
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'shop' })}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#0D261F] underline underline-offset-8 decoration-[#C5A059] hover:text-[#8E6F36] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Browse All Pieces</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Column Featured Product Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {displayProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        {/* Asymmetric Category Showcase */}
        <div className="mt-16 pt-16 border-t border-black/8">
          <h3 className="font-serif text-2xl font-medium text-[#1C1A17] mb-8">
            Explore by Material & Craft
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {CATEGORY_TILES.map((tile) => (
              <a
                key={tile.category}
                href={`/shop?category=${encodeURIComponent(tile.category)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ page: 'shop', category: tile.category });
                }}
                className="group block text-left bg-white border border-black/6 overflow-hidden transition-all duration-300 ease-luxury hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#F2ECE1]">
                  <img
                    src={tile.image}
                    alt={`${tile.category} handcrafted by Vrindart`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.04]"
                  />
                </div>
                <div className="p-4">
                  <p className="font-serif text-base font-medium text-[#1C1A17]">
                    {tile.category}
                  </p>
                  <p className="text-xs text-[#6B655C] mt-1 leading-relaxed">{tile.note}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Craftsmanship Atelier Story (Midnight Emerald Contrast) */}
      <section className="bg-[#0D261F] text-[#FAF7F2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6">
              <div className="aspect-[4/3] overflow-hidden bg-[#15352C] border border-white/10">
                <img
                  src="/assets/aistudio/20261031_085536_dc270c57.jpg"
                  alt="Vrindart white cement Ganesh and Lakshmi idols curing after hand-painting in the studio"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <div className="flex items-center gap-4">
                <img
                  src="/assets/aistudio/file_0000000063288210ab1ff6f288beb711_70a89aad.png"
                  alt="Vrindart monogram crest"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 object-cover border border-[#C5A059]/40 bg-[#FAF7F2]"
                />
                <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#C5A059]">
                  Muzaffarnagar, Uttar Pradesh Workshop
                </p>
              </div>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium leading-tight text-balance">
                Poured in Small Batches, Hand-Painted & Packed with Care
              </h2>
              <p className="text-sm sm:text-base text-[#D5CFC4] leading-relaxed">
                From our studio in Muzaffarnagar, Uttar Pradesh, every white cement idol begins in
                precision silicone molds using high-strength white cement, cures naturally for crisp
                facial expressions, and is hand-painted stroke by stroke. Each pair ships inside a
                custom 10 × 8 × 6 cm divided box with bubble cushioning to protect every crown and
                lotus petal in transit.
              </p>

              <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-white/12">
                <div>
                  <p className="text-sm italic text-[#FAF7F2] leading-relaxed">
                    “The 8.5 cm Ganesh-Lakshmi white cement set arrived in dual bubble compartments
                    without a single mark—the painting on the eyes and crowns is remarkably fine.”
                  </p>
                  <p className="mt-2 text-xs text-[#C5A059]">
                    Ananya Sharma · Patron, Bengaluru
                  </p>
                </div>
                <div>
                  <p className="text-sm italic text-[#FAF7F2] leading-relaxed">
                    “Ordered both the unpainted raw white cement Lakshmi and the Mother Elephant pair
                    for our festive shelf—dense, solid weight and beautiful matte stone texture.”
                  </p>
                  <p className="mt-2 text-xs text-[#C5A059]">
                    Rohan Kulkarni · Collector, Pune
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      {/* Section 4: Studio Provenance & Patron Questions */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4 space-y-3">
            <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36]">
              Studio Reference
            </p>
            <h2 className="font-serif text-3xl font-medium text-[#1C1A17] leading-tight">
              Material, Sizing & India Delivery
            </h2>
            <p className="text-sm text-[#5C574F] leading-relaxed">
              Essential details on how Vrindart casts, paints, packs, and delivers white cement
              idols from Muzaffarnagar, Uttar Pradesh.
            </p>
          </div>

          <div className="lg:col-span-8 bg-white border border-black/8 divide-y divide-black/8">
            {VRINDART_FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq((prev) => (prev === idx ? null : idx))}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#FAF7F2]/60 transition-colors"
                  >
                    <h3 className="font-serif text-base font-medium text-[#1C1A17]">
                      {item.question}
                    </h3>
                    <ChevronDown
                      className={`w-4 h-4 text-[#8E6F36] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-[#47423B] leading-relaxed">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
