import { useState } from 'react';
import { ArrowLeft, ChevronDown, Minus, Plus, ShieldCheck, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';

export function ProductDetailPage({ productId }: { productId: string }) {
  const { products, navigate, addToCart } = useStore();
  const product = products.find((p) => p.id === productId) || products[0];

  const [qty, setQty] = useState(1);
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [openAccordion, setOpenAccordion] = useState<'dimensions' | 'care' | 'shipping'>(
    'dimensions'
  );

  if (!product) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-20 text-center">
        <h1 className="font-serif text-3xl text-[#1C1A17] mb-4">Edition Not Found</h1>
        <button
          type="button"
          onClick={() => navigate({ page: 'shop' })}
          className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium"
        >
          Return to Collection
        </button>
      </main>
    );
  }

  const gallery =
    product.galleryImages && product.galleryImages.length > 0
      ? product.galleryImages
      : [product.imageUrl];
  const activeImage =
    selectedImage && gallery.includes(selectedImage) ? selectedImage : gallery[0];

  const maxQty = Math.max(1, product.stock);

  const handleBuyNow = () => {
    addToCart(product, qty, false);
    navigate({ page: 'cart' });
  };

  return (
    <main className="pb-24 md:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 lg:py-12">
        <button
          type="button"
          onClick={() => navigate({ page: 'shop' })}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#5C574F] hover:text-[#0D261F] mb-8 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Collection</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Sticky Photography Column */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
            <div className="aspect-[4/3] w-full overflow-hidden bg-white border border-black/8">
              <img
                src={activeImage}
                alt={product.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain sm:object-cover"
              />
            </div>
            {gallery.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={imgUrl}
                    type="button"
                    onClick={() => setSelectedImage(imgUrl)}
                    className={`w-20 h-20 shrink-0 overflow-hidden bg-white border transition-colors ${
                      activeImage === imgUrl
                        ? 'border-[#0D261F] ring-1 ring-[#0D261F]'
                        : 'border-black/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.title} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-4 text-xs text-[#5C574F] bg-white border border-black/6 p-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#C5A059] shrink-0" />
                <span>Signed atelier certificate included</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-[#C5A059] shrink-0" />
                <span>Insured wooden-crate dispatch</span>
              </div>
            </div>
          </div>

          {/* Contiguous Purchase Module */}
          <div className="lg:col-span-5 space-y-6">
            <div className="pb-6 border-b border-black/8">
              <div className="flex items-center gap-2 text-xs text-[#8E6F36] mb-3">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.artisanOrigin}</span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17] leading-tight text-balance">
                {product.title}
              </h1>
              <p className="mt-2 text-sm text-[#5C574F]">{product.subtitle}</p>

              <div className="mt-6 flex items-baseline justify-between gap-4">
                <span className="text-2xl font-semibold text-[#1C1A17] tabular-nums">
                  {formatINR(product.price)}
                </span>
                <span className="text-xs font-medium text-[#47423B] tabular-nums">
                  {product.stock > 0
                    ? `${product.stock} in atelier edition`
                    : 'Currently out of stock'}
                </span>
              </div>
            </div>

            <p className="text-sm sm:text-[15px] text-[#47423B] leading-relaxed">
              {product.description}
            </p>

            {/* Quantity & Purchase Actions */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-4">
                <span className="text-xs font-medium uppercase tracking-wider text-[#5C574F]">
                  Quantity
                </span>
                <div className="inline-flex items-center border border-black/14 bg-white">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="px-3.5 py-2.5 hover:bg-[#F2ECE1] transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-4 text-sm font-medium tabular-nums">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                    aria-label="Increase quantity"
                    className="px-3.5 py-2.5 hover:bg-[#F2ECE1] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => addToCart(product, qty, true)}
                  className="px-6 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:bg-black/30 transition-colors"
                >
                  Add to Bag
                </button>
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={handleBuyNow}
                  className="px-6 py-3.5 bg-[#C5A059] text-[#0D261F] text-sm font-semibold hover:bg-[#B7914A] disabled:bg-black/20 transition-colors"
                >
                  Buy Now
                </button>
              </div>
            </div>

            {/* Accordion Specifications */}
            <div className="pt-4 border-t border-black/10 divide-y divide-black/10">
              <div>
                <button
                  type="button"
                  onClick={() => setOpenAccordion('dimensions')}
                  className="w-full py-4 flex items-center justify-between text-left text-sm font-medium text-[#1C1A17]"
                >
                  <span>Dimensions & Weight</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openAccordion === 'dimensions' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'dimensions' && (
                  <p className="pb-4 text-sm text-[#5C574F] leading-relaxed">
                    {product.dimensions}
                  </p>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setOpenAccordion('care')}
                  className="w-full py-4 flex items-center justify-between text-left text-sm font-medium text-[#1C1A17]"
                >
                  <span>Material & Preservation</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openAccordion === 'care' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'care' && (
                  <p className="pb-4 text-sm text-[#5C574F] leading-relaxed">{product.care}</p>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setOpenAccordion('shipping')}
                  className="w-full py-4 flex items-center justify-between text-left text-sm font-medium text-[#1C1A17]"
                >
                  <span>Insured Pan-India Delivery</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      openAccordion === 'shipping' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'shipping' && (
                  <p className="pb-4 text-sm text-[#5C574F] leading-relaxed">
                    Dispatched from our Jaipur atelier in custom foam-lined packaging within 48 hours.
                    Complimentary pan-India shipping on all orders.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Purchase Bar (<= 15% viewport height) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FAF7F2]/95 backdrop-blur-md border-t border-black/10 px-4 py-3 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B655C] truncate max-w-[160px]">{product.title}</p>
          <p className="text-sm font-semibold text-[#1C1A17] tabular-nums">
            {formatINR(product.price)}
          </p>
        </div>
        <button
          type="button"
          disabled={product.stock <= 0}
          onClick={() => addToCart(product, qty, true)}
          className="px-5 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium whitespace-nowrap shrink-0"
        >
          {product.stock > 0 ? 'Add to Bag' : 'Sold Out'}
        </button>
      </div>
    </main>
  );
}
