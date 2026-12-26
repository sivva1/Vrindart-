import { useStore } from '../context/StoreContext';

export function Footer() {
  const { navigate } = useStore();

  return (
    <footer className="bg-[#0D261F] text-[#FAF7F2] border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/icon-192x192.png"
                alt="Vrindart Studio monogram"
                width={36}
                height={36}
                loading="lazy"
                decoding="async"
                className="w-9 h-9 object-cover bg-[#FAF7F2] border border-[#C5A059]/40"
              />
              <span className="font-serif text-2xl font-semibold tracking-tight text-[#FAF7F2]">
                Vrindart
              </span>
            </div>
            <p className="text-sm text-[#D5CFC4] leading-relaxed max-w-sm">
              Handcrafted pure white cement idols, sculpted elephant decor, brass urlis, and sacred
              Pichwai artworks created in Muzaffarnagar, Uttar Pradesh with safe compact packaging
              across India.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-medium tracking-[0.16em] uppercase text-[#C5A059]">
              Studio Editions
            </h3>
            <ul className="space-y-2.5 text-sm text-[#D5CFC4]">
              <li>
                <a
                  href="/shop?category=White%20Cement%20Idols"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop', category: 'White Cement Idols' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  White Cement Idols
                </a>
              </li>
              <li>
                <a
                  href="/shop?category=Cement%20Decor"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop', category: 'Cement Decor' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Cement Decor
                </a>
              </li>
              <li>
                <a
                  href="/shop?category=Sacred%20Brass"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop', category: 'Sacred Brass' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Sacred Brass
                </a>
              </li>
              <li>
                <a
                  href="/shop?category=Spiritual%20Art"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop', category: 'Spiritual Art' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Spiritual Art
                </a>
              </li>
              <li>
                <a
                  href="/product?id=raw-white-cement-lakshmi-idol"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'product', id: 'raw-white-cement-lakshmi-idol' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Unpainted Raw Casts
                </a>
              </li>
              <li>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'shop' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  All Handcrafted Pieces
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-medium tracking-[0.16em] uppercase text-[#C5A059]">
              Atelier &amp; Patron Care
            </h3>
            <div className="space-y-2 text-sm text-[#D5CFC4]">
              <p>Vrindart Studio · Muzaffarnagar, Uttar Pradesh (251001)</p>
              <p>
                <a
                  href="mailto:support@vrindart.in"
                  className="hover:text-white underline underline-offset-4 decoration-[#C5A059]/60 transition-colors"
                >
                  support@vrindart.in
                </a>
              </p>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#D5CFC4]">
                <a
                  href="https://youtube.com/@vrindart"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  YouTube
                </a>
                <span aria-hidden="true" className="text-[#C5A059]/50">·</span>
                <a
                  href="https://www.instagram.com/vrindart.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  Instagram
                </a>
                <span aria-hidden="true" className="text-[#C5A059]/50">·</span>
                <a
                  href="https://pin.it/1rZ4SrGxt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  Pinterest
                </a>
              </p>
              <div className="mt-2 p-3 bg-[#15352C] border border-[#C5A059]/35 text-xs text-[#FAF7F2] space-y-1 leading-relaxed">
                <p className="font-semibold text-[#FDE68A]">
                  Damage Refund Policy (Mandatory):
                </p>
                <p className="text-[#D5CFC4]">
                  Refund or free replacement for transit damage is valid <strong>only</strong> with
                  an uncut 360° unboxing video from sealed parcel opening.
                </p>
                <p className="text-[#D5CFC4] pt-0.5">
                  India Post (₹80): If undelivered at doorstep, collect from your nearest Post
                  Office.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
                <a
                  href="/creators"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'creators' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059] text-[#FDE68A] hover:text-white transition-colors"
                >
                  Discover Creators
                </a>
                <a
                  href="/sell"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'sell' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059] text-[#FDE68A] hover:text-white transition-colors"
                >
                  Sell on Vrindart
                </a>
                <a
                  href="/creator-dashboard"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'creator-dashboard' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  Creator Dashboard
                </a>
                <a
                  href="/legal"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'legal' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  Policies &amp; Grievance
                </a>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'about' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  About Vrindart
                </a>
                <a
                  href="/faq"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'faq' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  Studio FAQ
                </a>
                <a
                  href="/auth"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'auth' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  Order History
                </a>
                <a
                  href="/cart"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'cart' });
                  }}
                  className="underline underline-offset-4 decoration-[#C5A059]/60 hover:text-white transition-colors"
                >
                  Shopping Bag
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#A9A398]">
          <p>© {new Date().getFullYear()} Vrindart Studio · Muzaffarnagar, Uttar Pradesh</p>
          <p>
            India Post (₹80) &amp; Other Courier (₹120) · Unboxing video required for damage refunds
          </p>
        </div>
      </div>
    </footer>
  );
}
