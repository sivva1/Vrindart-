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
  creatorId?: string;
  creatorStoreSlug?: string;
  creatorStoreName?: string;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  madeToOrder?: boolean;
  leadTimeDays?: number;
  videoUrl?: string;
  countryOfOrigin?: string;
  hsnCode?: string;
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
  creatorId?: string;
  creatorStoreSlug?: string;
  creatorStoreName?: string;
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
  role: 'customer' | 'admin' | 'creator';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CreatorStatus = 'pending' | 'approved' | 'suspended';

export interface CreatorSocialLinks {
  instagram?: string;
  youtube?: string;
  pinterest?: string;
  website?: string;
}

export interface CreatorProfile {
  id: string; // matches ownerUid
  ownerUid: string;
  storeName: string;
  storeSlug: string;
  tagline: string;
  bio: string;
  story?: string;
  craftSpecialty: string;
  city: string;
  state: string;
  logoUrl?: string;
  bannerUrl?: string;
  socialLinks?: CreatorSocialLinks;
  status: CreatorStatus;
  isHandmadeVerified: boolean;
  commissionRate?: number; // admin override; falls back to platform default (5%)
  referralCode: string;
  referredBy?: string;
  followersCount: number;
  ratingAverage?: number;
  ratingCount?: number;
  suspensionReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type GstRegistrationType = 'unregistered_enrolment' | 'regular_gst' | 'composition_gst';

export interface CreatorKyc {
  id: string; // matches ownerUid
  ownerUid: string;
  legalName: string;
  email: string;
  phone: string;
  businessType: 'individual' | 'sole_proprietorship' | 'partnership' | 'llp' | 'pvt_ltd';
  panNumber: string;
  gstType: GstRegistrationType;
  gstinOrEnrolmentId: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  bankAccountHolder: string;
  bankAccountLast4: string;
  bankIfsc: string;
  bankName: string;
  upiId?: string;
  complianceAccepted: boolean;
  complianceAcceptedAt?: unknown;
  kycStatus: 'pending' | 'verified' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomOrderRequest {
  id: string;
  creatorId: string;
  creatorStoreName: string;
  buyerUid: string;
  buyerName: string;
  buyerEmail: string;
  title: string;
  details: string;
  budgetINR?: number;
  quantity: number;
  status: 'new' | 'quoted' | 'accepted' | 'declined' | 'cancelled';
  quotedPriceINR?: number;
  creatorReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GrievanceTicket {
  id: string;
  userId: string;
  submitterName: string;
  submitterEmail: string;
  orderId?: string;
  category:
    | 'Order & Delivery'
    | 'Refund & Return'
    | 'Creator Conduct'
    | 'IP / Counterfeit'
    | 'Privacy / Data (DPDP)'
    | 'Other';
  subject: string;
  message: string;
  status: 'open' | 'in_review' | 'resolved';
  adminResponse?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketplaceSettings {
  defaultCommissionPercent: number;
  joiningFeeINR: number;
  listingFeeINR: number;
  grievanceOfficerName: string;
  grievanceOfficerEmail: string;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: 'creator' | 'product' | 'settings' | 'grievance' | 'order';
  targetId: string;
  summary: string;
  createdAt?: unknown;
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
  creatorId?: string;
  creatorStoreName?: string;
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
  | { page: 'admin' }
  | { page: 'sell' }
  | { page: 'creators' }
  | { page: 'creator'; slug: string }
  | { page: 'creator-dashboard' }
  | { page: 'legal'; section?: string };

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'error';
}
