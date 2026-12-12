import { ArrowRight, Mail, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { VRINDART_FAQ_ITEMS } from '../components/SeoHead';
import { IndiaPostPickupNotice, UnboxingVideoNotice } from '../components/DeliveryBadges';

export function FaqPage() {
  const { navigate } = useStore();

  const groupedCategories = Array.from(new Set(VRINDART_FAQ_ITEMS.map((item) => item.category)));

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-12">
      {/* Page Header */}
      <div className="border-b border-black/8 pb-8">
        <nav aria-label="Breadcrumb" className="text-xs text-[#6B655C] mb-5 flex items-center gap-2">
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
          <span className="text-[#1C1A17] font-medium">Frequently Asked Questions</span>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36]">
              Vrindart Patron Reference
            </p>
            <h1 className="font-serif text-3xl sm:text-5xl font-medium text-[#1C1A17] leading-tight">
              Materials, Sizing, Packing & India Delivery FAQ
            </h1>
            <p className="text-sm sm:text-base text-[#5C574F] leading-relaxed">
              Clear studio answers covering how Vrindart casts white cement idols in Muzaffarnagar,
              standard 8.5 cm sizing, cushioned divider boxing, ₹80 India Post / ₹120 Courier rates,
              and unboxing video guidelines.
            </p>
          </div>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              navigate({ page: 'shop' });
            }}
            className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <span>Browse Collection</span>
            <ArrowRight className="w-4 h-4 text-[#C5A059]" />
          </a>
        </div>
      </div>

      {/* Category Anchor Strip + Full Visible Q&A */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
          <div className="bg-white border border-black/8 p-5 space-y-3">
            <h2 className="font-serif text-lg font-medium text-[#1C1A17]">Topics Covered</h2>
            <ul className="space-y-2 text-xs">
              {groupedCategories.map((category) => (
                <li key={category}>
                  <a
                    href={`#${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    className="text-[#47423B] hover:text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]/60"
                  >
                    {category}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <UnboxingVideoNotice variant="compact" />
          <IndiaPostPickupNotice compact />

          <div className="bg-white border border-black/8 p-5 space-y-2.5 text-xs text-[#47423B]">
            <p className="font-semibold text-[#1C1A17] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
              <span>Need Direct Assistance?</span>
            </p>
            <p className="leading-relaxed">
              Write to our Muzaffarnagar workshop anytime for custom bulk gifting or order tracking.
            </p>
            <a
              href="mailto:vrindart7@gmail.com"
              className="inline-flex items-center gap-1.5 font-semibold text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
            >
              <Mail className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>vrindart7@gmail.com</span>
            </a>
          </div>
        </aside>

        <div className="lg:col-span-8 space-y-8">
          {groupedCategories.map((category) => {
            const entries = VRINDART_FAQ_ITEMS.filter((item) => item.category === category);
            const anchorId = category.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            return (
              <section key={category} id={anchorId} className="space-y-4">
                <h2 className="font-serif text-2xl font-medium text-[#1C1A17] pb-2 border-b border-black/8">
                  {category}
                </h2>
                <div className="bg-white border border-black/8 divide-y divide-black/8">
                  {entries.map((entry) => (
                    <article key={entry.question} className="p-6 space-y-2">
                      <h3 className="font-serif text-lg font-medium text-[#1C1A17]">
                        {entry.question}
                      </h3>
                      <p className="text-sm text-[#47423B] leading-relaxed">{entry.answer}</p>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}

          <div className="bg-[#0D261F] text-[#FAF7F2] p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-medium">Explore Handcrafted Editions</h2>
              <p className="text-xs sm:text-sm text-[#D5CFC4]">
                Discover 8.5 cm White Cement Idols, Cement Elephants, Sacred Brass, and Pichwai Art.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <a
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ page: 'about' });
                }}
                className="text-xs font-medium text-[#FDE68A] underline underline-offset-4 decoration-[#C5A059]"
              >
                About Studio
              </a>
              <a
                href="/shop"
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ page: 'shop' });
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C5A059] text-[#0D261F] text-xs font-semibold hover:bg-[#D5B572] transition-colors"
              >
                <span>Shop All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
