import { ArrowRight, CheckCircle2, Layers, MapPin, PackageCheck, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OfflineHomesShowcase } from '../components/OfflineHomesShowcase';
import { IndiaPostLogo, IndiaPostPickupNotice, UnboxingVideoNotice } from '../components/DeliveryBadges';

export function AboutPage() {
  const { navigate } = useStore();

  const craftStages = [
    {
      step: '01 · Precision Casting',
      title: 'High-Density Pure White Cement',
      body: 'Every murti and elephant pair is poured in small studio batches inside detailed silicone molds using clean white cement—giving compact 8.5 cm and 14 cm sculptures dense stone-like weight without hollow chalky fragility.',
    },
    {
      step: '02 · Natural Curing & Sanding',
      title: 'Crisp Edges & Velvet Matte Finish',
      body: 'Casted pieces cure patiently on studio racks before careful seam sanding by hand, preserving fine eye lines, crown reliefs, lotus petals, and ornamental ankle bells.',
    },
    {
      step: '03 · Hand-Painted or Raw Stone',
      title: 'Sealed Mineral Pigments & DIY Options',
      body: 'Our painted editions receive delicate brushwork in serene pastel and antique gold accents, while our Matte Raw White Cement Lakshmi remains unpigmented for minimalist altars or personal DIY painting.',
    },
    {
      step: '04 · Twin-Divider Protection',
      title: '10 × 8 × 6 cm Cushioned Studio Box',
      body: 'Pairs are wrapped in multi-layer bubble cushioning inside separate box compartments before leaving Muzaffarnagar (251001), preventing piece-to-piece contact during pan-India postal or courier transit.',
    },
  ];

  return (
    <main className="pb-16">
      {/* Editorial Studio Header */}
      <section className="border-b border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16">
          <nav aria-label="Breadcrumb" className="text-xs text-[#6B655C] mb-6 flex items-center gap-2">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'home' });
              }}
              className="hover:text-[#0D261F] transition-colors"
            >
              Home
            </a>
            <span aria-hidden="true">/</span>
            <span className="text-[#1C1A17] font-medium">About Vrindart</span>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#8E6F36]">
                Studio Story · Muzaffarnagar, Uttar Pradesh
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1C1A17] leading-[1.1] text-balance">
                Handcrafted White Cement Idols & Sacred Studio Decor
              </h1>
              <p className="text-base text-[#47423B] leading-relaxed">
                Vrindart (vrindart.in) is an independent Indian sculptural studio rooted in
                Muzaffarnagar, Uttar Pradesh (PIN 251001). Before bringing our studio online, we
                placed handcrafted white cement idols directly into more than 150 homes through local
                markets—refining mold precision, paint finishes, and safe compact packaging through
                real patron feedback.
              </p>
              <p className="text-sm sm:text-base text-[#5C574F] leading-relaxed">
                Alongside our core pure white cement Ganesh-Lakshmi sets, Baby Ganesha murtis, and
                alabaster-tone elephant decor, we curate heavy hammered brass urlis from Uttar
                Pradesh metalworkers and natural-pigment 24k gold-leaf Pichwai artworks.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-5">
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop' });
                  }}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
                >
                  <span>Explore Studio Collection</span>
                  <ArrowRight className="w-4 h-4 text-[#C5A059]" />
                </a>
                <a
                  href="/faq"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'faq' });
                  }}
                  className="text-sm font-medium text-[#0D261F] underline underline-offset-8 decoration-[#C5A059] hover:text-[#8E6F36] transition-colors"
                >
                  Read Patron FAQ
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="aspect-[4/3] overflow-hidden bg-white border border-black/8">
                <img
                  src="/assets/aistudio/20261031_085536_dc270c57.jpg"
                  alt="Vrindart white cement Ganesh and Lakshmi idols curing after hand-painting in Muzaffarnagar studio"
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Four-Stage Studio Process */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-20">
        <div className="max-w-2xl mb-10 space-y-2">
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36]">
            Atelier Process
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17]">
            From Silicone Mold to Cushioned Transit Box
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {craftStages.map((stage) => (
            <article key={stage.step} className="bg-white border border-black/8 p-6 sm:p-7 space-y-2.5">
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#8E6F36]">
                {stage.step}
              </p>
              <h3 className="font-serif text-xl font-medium text-[#1C1A17]">{stage.title}</h3>
              <p className="text-sm text-[#47423B] leading-relaxed">{stage.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 150+ Offline Households Showcase in Midnight Emerald */}
      <section className="bg-[#0D261F] text-[#FAF7F2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-20">
          <OfflineHomesShowcase />
        </div>
      </section>

      {/* Materials, Delivery & Patron Protection Transparency */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-20 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 bg-white border border-black/8 p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2 text-[#0D261F]">
              <MapPin className="w-4 h-4 text-[#C5A059]" />
              <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
                Workshop & Identity
              </h2>
            </div>
            <dl className="space-y-3 text-sm text-[#47423B]">
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#6B655C]">Brand & Storefront</dt>
                <dd className="font-medium text-[#1C1A17]">Vrindart (https://vrindart.in)</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#6B655C]">Origin Studio</dt>
                <dd className="font-medium text-[#1C1A17]">
                  Muzaffarnagar, Uttar Pradesh, PIN 251001, India
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#6B655C]">Direct Patron Support</dt>
                <dd>
                  <a
                    href="mailto:vrindart7@gmail.com"
                    className="font-medium text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
                  >
                    vrindart7@gmail.com
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#6B655C]">Specialty Editions</dt>
                <dd>
                  Pure White Cement Idols (8.5 cm & DIY Raw), Alabaster Cement Elephant Pairs,
                  Hammered Antique Brass Urlis, and 24k Gold-Leaf Pichwai Artworks.
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#6B655C]">Official Channels</dt>
                <dd className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                  <a
                    href="https://youtube.com/@vrindart"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#0D261F] underline underline-offset-4 decoration-[#C5A059] hover:text-[#8E6F36] transition-colors"
                  >
                    YouTube (@vrindart)
                  </a>
                  <a
                    href="https://www.instagram.com/vrindart.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#0D261F] underline underline-offset-4 decoration-[#C5A059] hover:text-[#8E6F36] transition-colors"
                  >
                    Instagram (@vrindart.in)
                  </a>
                  <a
                    href="https://pin.it/1rZ4SrGxt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#0D261F] underline underline-offset-4 decoration-[#C5A059] hover:text-[#8E6F36] transition-colors"
                  >
                    Pinterest
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-black/8 p-6 sm:p-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-[#C5A059]" />
                  <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
                    Clear Pan-India Delivery & Claim Rules
                  </h2>
                </div>
                <IndiaPostLogo compact />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-4 bg-[#FAF7F2] border border-black/8 space-y-1">
                  <p className="font-semibold text-[#1C1A17]">India Post Registered Parcel · ₹80</p>
                  <p className="text-xs text-[#5C574F] leading-relaxed">
                    Covers rural, semi-urban, and metro PIN codes across India directly from
                    Muzaffarnagar (251001).
                  </p>
                </div>
                <div className="p-4 bg-[#FAF7F2] border border-black/8 space-y-1">
                  <p className="font-semibold text-[#1C1A17]">Other Courier Delivery · ₹120</p>
                  <p className="text-xs text-[#5C574F] leading-relaxed">
                    Priority private courier routing for faster metro and tier-1 city transit.
                  </p>
                </div>
              </div>

              <IndiaPostPickupNotice compact />
              <UnboxingVideoNotice variant="compact" />
            </div>

            <div className="bg-[#FAF7F2] border border-black/8 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Layers className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-[#47423B]">
                  Looking for care guidance, idol sizing, or checkout security details?
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <a
                  href="/shop?category=White%20Cement%20Idols"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop', category: 'White Cement Idols' });
                  }}
                  className="text-xs font-semibold text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
                >
                  Shop White Cement Idols
                </a>
                <a
                  href="/faq"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'faq' });
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Full FAQ Guide</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
