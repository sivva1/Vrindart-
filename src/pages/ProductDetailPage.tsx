import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  ZoomIn,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR, formatTimestamp } from '../lib/format';
import { lookupIndianPincode } from '../lib/pincode';
import { ProductCard } from '../components/ProductCard';

export function ProductDetailPage({ productId }: { productId: string }) {
  const {
    products,
    navigate,
    addToCart,
    isSaved,
    toggleSaved,
    user,
    userProfile,
    userOrders,
    reviews,
    reviewStatsByProduct,
    submitVerifiedReview,
    deleteVerifiedReview,
    showToast,
  } = useStore();
  const product = products.find((p) => p.id === productId) || products[0];

  const [qty, setQty] = useState(1);
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [pinInput, setPinInput] = useState('');
  const [checkedPin, setCheckedPin] = useState('');
  const [openAccordion, setOpenAccordion] = useState<'dimensions' | 'care' | 'shipping'>(
    'dimensions'
  );
  const touchStartX = useRef<number | null>(null);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerCity, setReviewerCity] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
    setQty(1);
    setZoomActive(false);
  }, [product?.id]);

  useEffect(() => {
    if (userProfile?.pincode && !pinInput) {
      setPinInput(userProfile.pincode);
      setCheckedPin(userProfile.pincode);
    }
  }, [userProfile?.pincode, pinInput]);

  useEffect(() => {
    const defaultName = userProfile?.displayName || user?.displayName || '';
    const defaultCity = userProfile?.city || '';
    if (defaultName && !reviewerName) setReviewerName(defaultName);
    if (defaultCity && !reviewerCity) setReviewerCity(defaultCity);
  }, [userProfile?.displayName, userProfile?.city, user?.displayName, reviewerName, reviewerCity]);

  const pinLookup = useMemo(
    () => (checkedPin ? lookupIndianPincode(checkedPin) : null),
    [checkedPin]
  );

  const productReviews = useMemo(
    () => (product ? reviews.filter((r) => r.productId === product.id) : []),
    [reviews, product]
  );

  const ratingStats = product ? reviewStatsByProduct[product.id] : undefined;

  const ratingBreakdown = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of productReviews) {
      const rounded = Math.min(5, Math.max(1, Math.round(r.rating)));
      counts[rounded] += 1;
    }
    return counts;
  }, [productReviews]);

  const verifiedPurchaseSlot = useMemo(() => {
    if (!product || !user?.emailVerified) return null;
    for (const ord of userOrders) {
      if (ord.paymentStatus !== 'verified') continue;
      const idx = ord.items.findIndex((i) => i.productId === product.id);
      if (idx !== -1) {
        const expectedReviewId = `${ord.id}_${idx}`;
        const existingReview = productReviews.find((r) => r.id === expectedReviewId) || null;
        return { orderId: ord.id, itemIndex: idx, existingReview };
      }
    }
    return null;
  }, [product, user?.emailVerified, userOrders, productReviews]);

  useEffect(() => {
    if (verifiedPurchaseSlot?.existingReview) {
      setReviewRating(verifiedPurchaseSlot.existingReview.rating);
      setReviewTitle(verifiedPurchaseSlot.existingReview.title);
      setReviewComment(verifiedPurchaseSlot.existingReview.comment);
      setReviewerName(verifiedPurchaseSlot.existingReview.reviewerName);
      setReviewerCity(verifiedPurchaseSlot.existingReview.reviewerCity || '');
    } else {
      setReviewRating(5);
      setReviewTitle('');
      setReviewComment('');
    }
  }, [verifiedPurchaseSlot?.existingReview?.id, product?.id]);

  const companionProducts = useMemo(() => {
    if (!product) return [];
    const sameCategory = products.filter(
      (p) => p.id !== product.id && p.category === product.category
    );
    const others = products.filter(
      (p) => p.id !== product.id && p.category !== product.category
    );
    return [...sameCategory, ...others].slice(0, 3);
  }, [products, product]);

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
  const slideIndex = Math.min(activeIndex, gallery.length - 1);
  const outOfStock = product.stock <= 0;
  const maxQty = Math.max(1, product.stock);
  const saved = isSaved(product.id);

  const prevSlide = () => {
    setActiveIndex((prev) => (prev <= 0 ? gallery.length - 1 : prev - 1));
  };

  const nextSlide = () => {
    setActiveIndex((prev) => (prev + 1) % gallery.length);
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    addToCart(product, qty, false);
    navigate({ page: 'cart' });
  };

  const handlePinCheck = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckedPin(pinInput.trim());
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedPurchaseSlot) return;
    setSubmittingReview(true);
    try {
      await submitVerifiedReview({
        productId: product.id,
        orderId: verifiedPurchaseSlot.orderId,
        itemIndex: verifiedPurchaseSlot.itemIndex,
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
        reviewerName,
        reviewerCity,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <main className="pb-24 md:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 lg:py-12">
        <div className="flex items-center justify-between gap-4 mb-8">
          <button
            type="button"
            onClick={() => navigate({ page: 'shop' })}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#5C574F] hover:text-[#0D261F] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Collection</span>
          </button>

          <button
            type="button"
            onClick={() => toggleSaved(product)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border transition-colors ${
              saved
                ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                : 'bg-white text-[#1C1A17] border-black/12 hover:border-[#0D261F]'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${saved ? 'fill-[#C5A059] text-[#C5A059]' : 'text-[#C5A059]'}`}
            />
            <span>{saved ? 'Saved in Shortlist' : 'Save Piece'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Sticky Slide-Type Photography Carousel */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
            <div
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') prevSlide();
                if (e.key === 'ArrowRight') nextSlide();
              }}
              onMouseMove={(e) => {
                if (!zoomActive) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
                const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
                setZoomOrigin({ x, y });
              }}
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null || gallery.length <= 1) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
                const delta = endX - touchStartX.current;
                if (delta > 40) prevSlide();
                if (delta < -40) nextSlide();
                touchStartX.current = null;
              }}
              className="relative aspect-[4/3] w-full overflow-hidden bg-white border border-black/8 focus:outline-none"
            >
              <div
                className="flex h-full w-full transition-transform duration-500 ease-luxury"
                style={{ transform: `translateX(-${slideIndex * 100}%)` }}
              >
                {gallery.map((imgUrl, idx) => (
                  <img
                    key={`${imgUrl}-${idx}`}
                    src={imgUrl}
                    alt={`${product.title} slide ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    style={
                      zoomActive && idx === slideIndex
                        ? {
                            transform: 'scale(1.55)',
                            transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                          }
                        : undefined
                    }
                    className={`w-full h-full shrink-0 object-contain sm:object-cover transition-transform duration-300 ease-luxury ${
                      outOfStock ? 'opacity-80' : ''
                    } ${zoomActive ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
                    onClick={() => setZoomActive((z) => !z)}
                  />
                ))}
              </div>

              {outOfStock && (
                <div className="absolute top-4 left-4 px-3 py-1.5 bg-[#1C1A17]/90 text-[#FAF7F2] text-xs font-medium tracking-wider uppercase z-10">
                  Out of Stock
                </div>
              )}

              <button
                type="button"
                onClick={() => setZoomActive((z) => !z)}
                aria-label={zoomActive ? 'Exit detail zoom' : 'Inspect sculpting details'}
                className={`absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium border transition-colors ${
                  zoomActive
                    ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                    : 'bg-[#FAF7F2]/90 text-[#1C1A17] border-black/10 hover:bg-white'
                }`}
              >
                <ZoomIn className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>{zoomActive ? 'Reset Zoom' : 'Inspect Detail'}</span>
              </button>

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={prevSlide}
                    aria-label="Previous product photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2.5 bg-[#FAF7F2]/90 text-[#1C1A17] hover:bg-white border border-black/10 shadow-sm transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextSlide}
                    aria-label="Next product photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2.5 bg-[#FAF7F2]/90 text-[#1C1A17] hover:bg-white border border-black/10 shadow-sm transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="absolute bottom-3 right-3 z-10 px-2.5 py-1 bg-[#1C1A17]/75 text-[#FAF7F2] text-[11px] font-medium tabular-nums">
                    {slideIndex + 1} / {gallery.length}
                  </div>

                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-[#1C1A17]/55 px-2.5 py-1.5">
                    {gallery.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`View slide ${idx + 1}`}
                        className={`h-1.5 transition-all ${
                          slideIndex === idx ? 'w-5 bg-[#C5A059]' : 'w-1.5 bg-white/75'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-thumb-${idx}`}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`w-20 h-20 shrink-0 overflow-hidden bg-white border transition-all ${
                      slideIndex === idx
                        ? 'border-[#0D261F] ring-1 ring-[#0D261F]'
                        : 'border-black/10 opacity-70 hover:opacity-100'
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#5C574F] bg-white border border-black/6 p-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#C5A059] shrink-0" />
                <span>Double bubble-wrapped in divided transit box</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-[#C5A059] shrink-0" />
                <span>Free delivery · Dispatched from Muzaffarnagar, UP</span>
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

              {ratingStats && ratingStats.count > 0 && (
                <a
                  href="#verified-reviews"
                  className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-[#0D261F] hover:text-[#8E6F36] transition-colors"
                >
                  <span className="inline-flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${
                          star <= Math.round(ratingStats.average)
                            ? 'fill-[#C5A059] text-[#C5A059]'
                            : 'text-black/20'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="tabular-nums font-semibold">{ratingStats.average.toFixed(1)}</span>
                  <span className="text-[#5C574F] underline underline-offset-4 decoration-[#C5A059]">
                    ({ratingStats.count} verified {ratingStats.count === 1 ? 'rating' : 'ratings'})
                  </span>
                </a>
              )}

              <div className="mt-6 flex items-baseline justify-between gap-4">
                <span className="text-2xl font-semibold text-[#1C1A17] tabular-nums">
                  {formatINR(product.price)}
                </span>
                <span
                  className={`text-xs font-medium tabular-nums ${
                    outOfStock ? 'text-[#8C2F2F]' : 'text-[#47423B]'
                  }`}
                >
                  {outOfStock
                    ? 'Out of Stock — Restocking Soon'
                    : `${product.stock} ready in studio`}
                </span>
              </div>
            </div>

            <p className="text-sm sm:text-[15px] text-[#47423B] leading-relaxed">
              {product.description}
            </p>

            {/* Quick In-the-Box Dimensions & Scale Strip */}
            <div className="grid grid-cols-2 gap-3 bg-[#F2ECE1]/70 border border-black/8 p-4 text-xs">
              <div>
                <span className="text-[#6B655C] block">Size & Weight</span>
                <span className="font-medium text-[#1C1A17] mt-0.5 block">{product.dimensions}</span>
              </div>
              <div>
                <span className="text-[#6B655C] block">Packing Protection</span>
                <span className="font-medium text-[#1C1A17] mt-0.5 block">
                  Cushioned divider box · ₹0 shipping
                </span>
              </div>
            </div>

            {/* Quantity & Purchase Actions */}
            <div className="space-y-3 pt-1">
              {!outOfStock && (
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
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product, qty, true)}
                  className="px-6 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:bg-black/25 disabled:cursor-not-allowed transition-colors"
                >
                  {outOfStock ? 'Out of Stock' : 'Add to Bag'}
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleBuyNow}
                  className="px-6 py-3.5 bg-[#C5A059] text-[#0D261F] text-sm font-semibold hover:bg-[#B7914A] disabled:bg-black/15 disabled:text-[#5C574F] disabled:cursor-not-allowed transition-colors"
                >
                  {outOfStock ? 'Unavailable' : 'Buy Now'}
                </button>
              </div>
            </div>

            {/* Delivery Estimator by Indian PIN Code */}
            <div className="bg-white border border-black/8 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#1C1A17]">
                  <MapPin className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Check Delivery Time by PIN Code</span>
                </div>
                <span className="text-[11px] text-[#0D261F] font-medium">Free Delivery (₹0)</span>
              </div>

              <form onSubmit={handlePinCheck} className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit PIN (e.g. 251001)"
                  aria-label="Enter delivery PIN code"
                  className="flex-1 px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs text-[#1C1A17] focus:outline-none focus:border-[#0D261F] tabular-nums"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors shrink-0"
                >
                  Check
                </button>
              </form>

              {pinLookup && (
                pinLookup.valid ? (
                  <div className="flex items-start gap-2 text-xs text-[#0D261F] bg-[#F2ECE1]/60 p-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium">
                        {pinLookup.zoneLabel} ({pinLookup.pincode}) — Arrives in {pinLookup.etaLabel}
                      </p>
                      <p className="text-[11px] text-[#5C574F] mt-0.5">
                        Dispatched within 48 hrs from Muzaffarnagar, UP in cushioned divider box.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#8C2F2F]">
                    Please enter a valid 6-digit Indian PIN code (e.g. 110001, 251001, 400001).
                  </p>
                )
              )}
            </div>

            {/* Accordion Specifications */}
            <div className="pt-2 border-t border-black/10 divide-y divide-black/10">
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
                  <div className="pb-4 text-sm text-[#5C574F] leading-relaxed space-y-2">
                    <p>
                      Dispatched from our Muzaffarnagar, Uttar Pradesh studio in custom foam-lined
                      packaging within 48 hours. Complimentary pan-India shipping on all orders.
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-[#0D261F]">
                      <Package className="w-3.5 h-3.5 text-[#C5A059]" />
                      <span>Transit damage? Instant free replacement via vrindart7@gmail.com</span>
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Verified Customer Ratings & Reviews */}
        <section id="verified-reviews" className="mt-16 pt-12 border-t border-black/8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36] mb-1.5">
                Verified Buyer Feedback
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1C1A17]">
                Patron Ratings & Craft Reviews
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 text-xs text-[#0D261F] bg-[#F2ECE1]/70 border border-black/8 px-3.5 py-2">
              <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
              <span>100% Authenticated Razorpay Purchases Only</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Summary + Review Form */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-black/8 p-6 space-y-5">
                {ratingStats && ratingStats.count > 0 ? (
                  <>
                    <div className="flex items-center gap-5">
                      <div className="text-center pr-5 border-r border-black/8">
                        <p className="font-serif text-4xl font-semibold text-[#0D261F] tabular-nums">
                          {ratingStats.average.toFixed(1)}
                        </p>
                        <div className="flex items-center justify-center gap-0.5 mt-1.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= Math.round(ratingStats.average)
                                  ? 'fill-[#C5A059] text-[#C5A059]'
                                  : 'text-black/20'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] text-[#6B655C] mt-1 tabular-nums">
                          {ratingStats.count} verified {ratingStats.count === 1 ? 'review' : 'reviews'}
                        </p>
                      </div>

                      <div className="flex-1 space-y-1.5 text-xs">
                        {[5, 4, 3, 2, 1].map((star) => {
                          const count = ratingBreakdown[star] || 0;
                          const pct =
                            ratingStats.count > 0 ? Math.round((count / ratingStats.count) * 100) : 0;
                          return (
                            <div key={star} className="flex items-center gap-2">
                              <span className="w-6 text-[#47423B] tabular-nums">{star}★</span>
                              <div className="flex-1 h-1.5 bg-[#F2ECE1] overflow-hidden">
                                <div
                                  className="h-full bg-[#C5A059]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="w-6 text-right text-[#6B655C] tabular-nums">
                                {count}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <p className="font-serif text-lg font-medium text-[#1C1A17]">
                      No verified ratings yet
                    </p>
                    <p className="text-xs text-[#5C574F] leading-relaxed">
                      Every rating on Vrindart is cryptographically linked to a verified order. Be
                      the first collector to rate this piece after delivery.
                    </p>
                  </div>
                )}
              </div>

              {verifiedPurchaseSlot ? (
                <form
                  onSubmit={handleReviewSubmit}
                  className="bg-white border border-black/10 p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-medium text-[#1C1A17]">
                      {verifiedPurchaseSlot.existingReview
                        ? 'Update Your Verified Review'
                        : 'Rate Your Purchased Piece'}
                    </h3>
                    <span className="text-[11px] font-medium text-[#0D261F] tabular-nums">
                      Order #{verifiedPurchaseSlot.orderId.slice(-8).toUpperCase()}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                      Your Rating
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          aria-label={`Rate ${star} out of 5 stars`}
                          className="p-1 transition-transform hover:scale-110"
                        >
                          <Star
                            className={`w-6 h-6 ${
                              star <= reviewRating
                                ? 'fill-[#C5A059] text-[#C5A059]'
                                : 'text-black/20'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="ml-2 text-xs font-medium text-[#1C1A17] tabular-nums">
                        {reviewRating} / 5
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#47423B] mb-1">
                        Display Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        placeholder="Aarav S."
                        className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#47423B] mb-1">
                        City (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={reviewerCity}
                        onChange={(e) => setReviewerCity(e.target.value)}
                        placeholder="Muzaffarnagar"
                        className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Review Headline
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder="Crisp finish and super safe packaging"
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Your Experience
                    </label>
                    <textarea
                      rows={3}
                      required
                      minLength={5}
                      maxLength={1000}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share how the sculpting detail, weight, and transit packing felt..."
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:opacity-50 transition-colors"
                  >
                    {submittingReview
                      ? 'Publishing...'
                      : verifiedPurchaseSlot.existingReview
                      ? 'Save Updated Review'
                      : 'Publish Verified Review'}
                  </button>
                </form>
              ) : (
                <div className="bg-[#FAF7F2] border border-black/8 p-5 text-xs text-[#5C574F] space-y-2">
                  <p className="font-medium text-[#1C1A17]">Verified Buyer Policy</p>
                  <p className="leading-relaxed">
                    {user
                      ? 'Ratings are unlocked automatically once you purchase this edition with your signed-in account.'
                      : 'Sign in with your buyer account after ordering this edition to submit a verified rating.'}
                  </p>
                </div>
              )}
            </div>

            {/* Right Review Cards */}
            <div className="lg:col-span-7 space-y-4">
              {productReviews.length === 0 ? (
                <div className="bg-white border border-black/8 p-8 text-center text-sm text-[#5C574F]">
                  Customer reviews will appear here as verified collectors share their unboxing
                  experiences.
                </div>
              ) : (
                productReviews.map((review) => {
                  const isMine = Boolean(user && review.userId === user.uid);
                  return (
                    <article
                      key={review.id}
                      className="bg-white border border-black/8 p-6 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-3.5 h-3.5 ${
                                    star <= review.rating
                                      ? 'fill-[#C5A059] text-[#C5A059]'
                                      : 'text-black/15'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D261F]">
                              <CheckCircle2 className="w-3 h-3 text-[#C5A059]" />
                              <span>Verified Buyer</span>
                            </span>
                          </div>
                          <h3 className="font-serif text-base font-medium text-[#1C1A17]">
                            {review.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-[#6B655C]">
                          <span>{formatTimestamp(review.createdAt)}</span>
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => deleteVerifiedReview(review.id)}
                              aria-label="Delete your review"
                              className="p-1 text-[#787269] hover:text-[#8C2F2F] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-sm text-[#47423B] leading-relaxed">{review.comment}</p>

                      <p className="text-xs text-[#6B655C]">
                        — <strong className="text-[#1C1A17]">{review.reviewerName}</strong>
                        {review.reviewerCity ? `, ${review.reviewerCity}` : ''}
                      </p>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Pairs Well Together */}
        {companionProducts.length > 0 && (
          <section className="mt-16 pt-12 border-t border-black/8">
            <div className="flex items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36] mb-1.5">
                  Complete Your Mandir or Gift Set
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#1C1A17]">
                  Pairs Well Together
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate({ page: 'shop' })}
                className="text-xs font-medium text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
              >
                View All
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {companionProducts.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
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
          disabled={outOfStock}
          onClick={() => addToCart(product, qty, true)}
          className="px-5 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium disabled:bg-black/30 whitespace-nowrap shrink-0"
        >
          {outOfStock ? 'Out of Stock' : 'Add to Bag'}
        </button>
      </div>
    </main>
  );
}
