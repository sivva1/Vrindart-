const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return inrFormatter.format(Math.round(amount));
}

export interface ProductDiscountInfo {
  hasDiscount: boolean;
  salePrice: number;
  originalPrice: number | null;
  savingsAmount: number;
  discountPercent: number;
}

export function getProductDiscount(item: {
  price: number;
  originalPrice?: number;
}): ProductDiscountInfo {
  const salePrice = Math.max(0, Math.round(Number(item.price) || 0));
  const mrp =
    typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice)
      ? Math.round(item.originalPrice)
      : 0;
  if (mrp > salePrice && salePrice > 0) {
    const savingsAmount = mrp - salePrice;
    const discountPercent = Math.max(1, Math.min(99, Math.round((savingsAmount / mrp) * 100)));
    return {
      hasDiscount: true,
      salePrice,
      originalPrice: mrp,
      savingsAmount,
      discountPercent,
    };
  }
  return {
    hasDiscount: false,
    salePrice,
    originalPrice: null,
    savingsAmount: 0,
    discountPercent: 0,
  };
}

export function sanitizeImageUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function slugifyProductId(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const suffix = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${suffix}` : `piece-${Date.now()}`;
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  try {
    if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    if (value instanceof Date) {
      return value.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    return 'Recent';
  } catch {
    return 'Recent';
  }
}
