import { useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, Plus, Sparkles, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR, getProductDiscount } from '../lib/format';
import type { Product } from '../types';

export function ProductCard({ product }: { product: Product }) {
  const { navigate, addToCart, isSaved, toggleSaved, reviewStatsByProduct } = useStore();
  const [imgError, setImgError] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  const gallery =
    product.galleryImages && product.galleryImages.length > 0
      ? product.galleryImages
      : [product.imageUrl];
  const safeIndex = Math.min(slideIndex, Math.max(0, gallery.length - 1));
  const outOfStock = product.stock <= 0;
  const saved = isSaved(product.id);
  const ratingStats = reviewStatsByProduct[product.id];
  const discount = getProductDiscount(product);

  return (
    <article className="group flex flex-col bg-white border border-black/6 transition-all duration-300 ease-luxury hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgba(13,38,31,0.28)]">
      <div
        onClick={() => navigate({ page: 'product', id: product.id })}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            navigate({ page: 'product', id: product.id });
          }
        }}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#F2ECE1] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0D261F]"
      >
        {!imgError && gallery[0] ? (
          <div
            className="flex h-full w-full transition-transform duration-500 ease-luxury"
            style={{ transform: `translateX(-${safeIndex * 100}%)` }}
          >
            {gallery.map((imgUrl, idx) => (
              <img
                key={`${imgUrl}-${idx}`}
                src={imgUrl}
                alt={`${product.title} — ${product.category} by Vrindart view ${idx + 1}`}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                onError={() => {
                  if (idx === 0) setImgError(true);
                }}
                className={`h-full w-full shrink-0 object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.03] ${
                  outOfStock ? 'opacity-70 grayscale-[20%]' : ''
                }`}
              />
            ))}
          </div>
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F2ECE1] to-[#E6DEC9] text-[#5C574F]">
            <Sparkles className="w-6 h-6 text-[#C5A059] mb-2" />
            <span className="font-serif text-sm text-[#1C1A17]">{product.title}</span>
          </div>
        )}

        {outOfStock ? (
          <div className="absolute top-3 left-3 px-2.5 py-1 bg-[#1C1A17]/90 text-[#FAF7F2] text-[11px] font-medium tracking-wider uppercase">
            Out of Stock
          </div>
        ) : (
          discount.hasDiscount && (
            <div className="absolute top-3 left-3 px-2.5 py-1 bg-[#0D261F] text-[#C5A059] text-[11px] font-semibold tracking-wider uppercase tabular-nums">
              {discount.discountPercent}% Off
            </div>
          )
        )}

        <button
          type="button"
          aria-label={saved ? `Remove ${product.title} from saved` : `Save ${product.title}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleSaved(product);
          }}
          className={`absolute top-3 right-3 p-2 border transition-colors ${
            saved
              ? 'bg-[#0D261F] text-[#C5A059] border-[#0D261F]'
              : 'bg-[#FAF7F2]/90 text-[#1C1A17] border-black/10 hover:bg-white'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-[#C5A059] text-[#C5A059]' : ''}`} />
        </button>

        {gallery.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous slide"
              onClick={(e) => {
                e.stopPropagation();
                setSlideIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
              }}
              className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 bg-[#FAF7F2]/90 text-[#1C1A17] opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white shadow-sm"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={(e) => {
                e.stopPropagation();
                setSlideIndex((prev) => (prev + 1) % gallery.length);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-[#FAF7F2]/90 text-[#1C1A17] opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white shadow-sm"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-[#1C1A17]/55 px-2 py-1">
              {gallery.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSlideIndex(idx);
                  }}
                  className={`h-1.5 transition-all ${
                    safeIndex === idx ? 'w-4 bg-[#C5A059]' : 'w-1.5 bg-white/70'
                  }`}
                />
              ))}
            </div>
          </>
        )}

        <div className="absolute right-3 bottom-3 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 ease-luxury hidden sm:flex justify-end">
          <button
            type="button"
            disabled={outOfStock}
            onClick={(e) => {
              e.stopPropagation();
              addToCart(product, 1, true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium tracking-wide hover:bg-[#163B30] disabled:bg-[#1C1A17]/70 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {!outOfStock && <Plus className="w-3.5 h-3.5 text-[#C5A059]" />}
            {outOfStock ? 'Out of Stock' : 'Add to Bag'}
          </button>
        </div>
      </div>

      <div className="p-5 flex flex-col flex-1 justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#6B655C] mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="shrink-0">{product.category}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{product.artisanOrigin}</span>
            </div>
            {ratingStats && ratingStats.count > 0 && (
              <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-semibold text-[#1C1A17] tabular-nums">
                <Star className="w-3 h-3 fill-[#C5A059] text-[#C5A059]" />
                <span>{ratingStats.average.toFixed(1)}</span>
                <span className="text-[#6B655C] font-normal">({ratingStats.count})</span>
              </span>
            )}
          </div>
          <h3 className="font-serif text-lg font-medium text-[#1C1A17] leading-snug">
            <a
              href={`/product?id=${encodeURIComponent(product.id)}`}
              onClick={(e) => {
                e.preventDefault();
                navigate({ page: 'product', id: product.id });
              }}
              className="hover:text-[#0D261F] transition-colors focus-visible:outline-2 focus-visible:outline-[#0D261F]"
            >
              {product.title}
            </a>
          </h3>
          <p className="mt-1 text-[11px] text-[#6B655C]">
            By{' '}
            <a
              href={`/creator/${encodeURIComponent(product.creatorStoreSlug || 'vrindart-studio')}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                navigate({
                  page: 'creator',
                  slug: product.creatorStoreSlug || 'vrindart-studio',
                });
              }}
              className="font-medium text-[#0D261F] underline underline-offset-2 decoration-[#C5A059]/60 hover:text-[#8E6F36]"
            >
              {product.creatorStoreName || 'Vrindart Studio'}
            </a>
          </p>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-black/6">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-[15px] font-semibold text-[#1C1A17] tabular-nums">
              {formatINR(product.price)}
            </span>
            {discount.hasDiscount && discount.originalPrice !== null && (
              <span className="text-xs text-[#787269] line-through tabular-nums">
                {formatINR(discount.originalPrice)}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => addToCart(product, 1, true)}
            className="text-xs font-medium text-[#0D261F] underline underline-offset-4 decoration-[#C5A059] hover:text-[#8E6F36] disabled:no-underline disabled:text-[#8C2F2F] transition-colors whitespace-nowrap shrink-0"
          >
            {outOfStock ? 'Out of Stock' : 'Quick Add'}
          </button>
        </div>
      </div>
    </article>
  );
}
