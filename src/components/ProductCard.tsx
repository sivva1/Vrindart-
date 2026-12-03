import { useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../lib/format';
import type { Product } from '../types';

export function ProductCard({ product }: { product: Product }) {
  const { navigate, addToCart } = useStore();
  const [imgError, setImgError] = useState(false);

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
        {!imgError && product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-700 ease-luxury group-hover:scale-[1.04]"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F2ECE1] to-[#E6DEC9] text-[#5C574F]">
            <Sparkles className="w-6 h-6 text-[#C5A059] mb-2" />
            <span className="font-serif text-sm text-[#1C1A17]">{product.title}</span>
          </div>
        )}

        <div className="absolute inset-x-3 bottom-3 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 ease-luxury hidden sm:flex justify-end">
          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={(e) => {
              e.stopPropagation();
              addToCart(product, 1, true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium tracking-wide hover:bg-[#163B30] disabled:bg-black/40 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
            {product.stock > 0 ? 'Add to Bag' : 'Sold Out'}
          </button>
        </div>
      </div>

      <div className="p-5 flex flex-col flex-1 justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6B655C] mb-1.5">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{product.artisanOrigin}</span>
          </div>
          <h3
            onClick={() => navigate({ page: 'product', id: product.id })}
            className="font-serif text-lg font-medium text-[#1C1A17] leading-snug cursor-pointer hover:text-[#0D261F] transition-colors"
          >
            {product.title}
          </h3>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-black/6">
          <span className="text-[15px] font-semibold text-[#1C1A17] tabular-nums">
            {formatINR(product.price)}
          </span>
          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => addToCart(product, 1, true)}
            className="text-xs font-medium text-[#0D261F] underline underline-offset-4 decoration-[#C5A059] hover:text-[#8E6F36] disabled:no-underline disabled:text-[#8E887E] transition-colors whitespace-nowrap shrink-0"
          >
            {product.stock > 0 ? 'Quick Add' : 'Waitlist'}
          </button>
        </div>
      </div>
    </article>
  );
}
