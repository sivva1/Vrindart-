export type ProductCategory =
  | 'White Cement Idols'
  | 'Cement Decor'
  | 'Sacred Brass'
  | 'Spiritual Art'
  | 'Makrana Stone'
  | 'Ritual Vessels';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'White Cement Idols',
  'Cement Decor',
  'Sacred Brass',
  'Spiritual Art',
  'Makrana Stone',
  'Ritual Vessels',
];

export interface Product {
  id: string;
  title: string;
  subtitle: string;
  category: ProductCategory;
  price: number;
  originalPrice?: number;
  stock: number;
  description: string;
  dimensions: string;
  care: string;
  imageUrl: string;
  galleryImages?: string[];
  artisanOrigin: string;
  featured: boolean;
  isLocalSeed?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  title: string;
  category: ProductCategory;
  artisanOrigin: string;
  price: number;
  originalPrice?: number;
  imageUrl: string;
  qty: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  pincode?: string;
  role: 'customer' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderStatus =
  | 'Confirmed'
  | 'Crafting & Packing'
  | 'Shipped'
  | 'Delivered';

export const ORDER_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Crafting & Packing',
  'Shipped',
  'Delivered',
];

export type ShippingMethod = 'india_post' | 'express_courier';

export const SHIPPING_RATES_INR: Record<ShippingMethod, number> = {
  india_post: 80,
  express_courier: 120,
};

export interface ShippingOption {
  id: ShippingMethod;
  label: string;
  subtitle: string;
  priceINR: number;
}

export const SHIPPING_OPTIONS: ShippingOption[] = [
  {
    id: 'india_post',
    label: 'India Post Delivery',
    subtitle: 'Tracked Registered Parcel across all Indian PIN codes',
    priceINR: 80,
  },
  {
    id: 'express_courier',
    label: 'Other Courier Delivery',
    subtitle: 'Private priority surface & air courier dispatch',
    priceINR: 120,
  },
];

export function getShippingMethodLabel(method?: ShippingMethod): string {
  if (method === 'india_post') return 'India Post Delivery';
  if (method === 'express_courier') return 'Other Courier Delivery';
  return 'Standard Studio Delivery';
}

export interface OrderLineItem {
  productId: string;
  title: string;
  qty: number;
  price: number;
  imageUrl?: string;
}

export interface OrderRecord {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderLineItem[];
  subtotalAmount?: number;
  shippingMethod?: ShippingMethod;
  shippingCost?: number;
  totalAmount: number;
  currency: 'INR';
  paymentMethod: 'razorpay' | 'razorpay_test';
  paymentStatus: 'verified' | 'pending_verification';
  orderStatus: OrderStatus;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReview {
  id: string;
  productId: string;
  orderId: string;
  itemIndex: number;
  userId: string;
  reviewerName: string;
  reviewerCity?: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductRatingSummary {
  average: number;
  count: number;
}

export type AppRoute =
  | { page: 'home' }
  | { page: 'shop'; category?: string; q?: string }
  | { page: 'product'; id: string }
  | { page: 'about' }
  | { page: 'faq' }
  | { page: 'cart' }
  | { page: 'auth' }
  | { page: 'admin' };

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'error';
}
