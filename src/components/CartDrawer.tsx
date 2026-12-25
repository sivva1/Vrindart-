import { Minus, Plus, ShoppingBag, Trash2, X, ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR, getProductDiscount } from '../lib/format';

export function CartDrawer() {
  const {
    cart,
    products,
    cartCount,
    cartSubtotal,
    cartSavings,
    drawerOpen,
    setDrawerOpen,
    updateCartQty,
    removeFromCart,
    navigate,
  } = useStore();

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        onClick={() => setDrawerOpen(false)}
        className="fixed inset-0 bg-[#0D261F]/40 backdrop-blur-[2px] transition-opacity"
      />
      <aside
        aria-label="Shopping Bag"
        className="relative z-10 w-full max-w-md bg-[#FAF7F2] h-full flex flex-col border-l border-black/10 shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-black/8">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#0D261F]" />
            <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
              Your Bag ({cartCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close bag"
            className="p-2 text-[#5C574F] hover:text-[#1C1A17] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cart.length > 0 && (
          <div className="px-6 py-3 bg-[#F2ECE1] border-b border-black/6 text-[11px] text-[#47423B] space-y-1">
            <p>
              <strong>Delivery:</strong> India Post ₹80 (collect at nearest Post Office if
              undelivered) · Courier ₹120.
            </p>
            <p className="text-[#0D261F] font-medium">
              Note: Product damage refunds are valid only with an uncut unboxing video.
            </p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-[#C5A059] mb-4 stroke-[1.3]" />
              <p className="font-serif text-xl text-[#1C1A17] mb-2">Your bag is empty</p>
              <p className="text-sm text-[#5C574F] max-w-xs mb-6">
                Explore handcrafted white cement idols, gold-accented elephant decor, sacred brass,
                and Pichwai artworks.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  navigate({ page: 'shop' });
                }}
                className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-black/8">
              {cart.map((item) => {
                const liveProd = products.find((p) => p.id === item.productId);
                const outOfStock = Boolean(liveProd && liveProd.stock <= 0);
                const itemDiscount = getProductDiscount(item);
                return (
                <li key={item.productId} className="py-5 first:pt-0 flex gap-4">
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    onClick={() => {
                      setDrawerOpen(false);
                      navigate({ page: 'product', id: item.productId });
                    }}
                    className="w-20 h-20 object-cover bg-[#F2ECE1] shrink-0 cursor-pointer border border-black/6"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          onClick={() => {
                            setDrawerOpen(false);
                            navigate({ page: 'product', id: item.productId });
                          }}
                          className="font-serif text-base font-medium text-[#1C1A17] leading-snug cursor-pointer hover:text-[#0D261F] truncate"
                        >
                          {item.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId)}
                          aria-label={`Remove ${item.title}`}
                          className="text-[#787269] hover:text-[#8C2F2F] p-1 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#6B655C] mt-0.5">{item.artisanOrigin}</p>
                      {outOfStock && (
                        <p className="text-[11px] font-medium text-[#8C2F2F] mt-1">
                          Out of Stock — remove to checkout
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center border border-black/12 bg-white">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.qty - 1)}
                          aria-label="Decrease quantity"
                          className="px-2.5 py-1.5 text-[#1C1A17] hover:bg-[#F2ECE1] transition-colors"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-3 text-xs font-medium tabular-nums">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.qty + 1)}
                          aria-label="Increase quantity"
                          className="px-2.5 py-1.5 text-[#1C1A17] hover:bg-[#F2ECE1] transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-semibold text-[#1C1A17] tabular-nums">
                          {formatINR(item.price * item.qty)}
                        </span>
                        {itemDiscount.hasDiscount && itemDiscount.originalPrice !== null && (
                          <span className="block text-[11px] text-[#787269] line-through tabular-nums">
                            {formatINR(itemDiscount.originalPrice * item.qty)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
                );
              })}
            </ul>
          )}
        </div>

        {cart.length > 0 && (
          <div className="px-6 py-5 bg-white border-t border-black/10 space-y-4">
            <div className="space-y-1.5">
              {cartSavings > 0 && (
                <div className="flex items-center justify-between text-xs text-[#0D261F] font-medium">
                  <span>Discount Savings</span>
                  <span className="tabular-nums">−{formatINR(cartSavings)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#5C574F]">Subtotal</span>
                <span className="text-base font-semibold text-[#1C1A17] tabular-nums">
                  {formatINR(cartSubtotal)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                navigate({ page: 'cart' });
              }}
              className="w-full flex items-center justify-center gap-2 px-6 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4 text-[#C5A059]" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
