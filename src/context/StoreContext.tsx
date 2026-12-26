import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  OperationType,
} from '../lib/firebase';
import { SEED_PRODUCTS } from '../data/seedCatalog';
import { sanitizeImageUrl, slugifyProductId } from '../lib/format';
import type {
  AppRoute,
  CartItem,
  CreatorProfile,
  MarketplaceSettings,
  OrderRecord,
  OrderStatus,
  Product,
  ProductCategory,
  ProductRatingSummary,
  ProductReview,
  ToastMessage,
  UserProfile,
} from '../types';

export const DEFAULT_MARKETPLACE_SETTINGS: MarketplaceSettings = {
  defaultCommissionPercent: 5,
  joiningFeeINR: 0,
  listingFeeINR: 0,
  grievanceOfficerName: 'Vrindart Grievance Desk',
  grievanceOfficerEmail: 'support@vrindart.in',
};

const CART_STORAGE_KEY = 'vrindart_bag_v1';
const SAVED_STORAGE_KEY = 'vrindart_saved_v1';

function parseLocationRoute(): AppRoute {
  const rawPath = window.location.pathname.toLowerCase();
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
  const params = new URLSearchParams(window.location.search);

  if (path === '/shop' || path === '/shop.html') {
    return {
      page: 'shop',
      category: params.get('category') || undefined,
      q: params.get('q') || undefined,
    };
  }
  if (path === '/product' || path === '/product.html') {
    return { page: 'product', id: params.get('id') || '' };
  }
  if (path === '/about' || path === '/about.html') {
    return { page: 'about' };
  }
  if (path === '/faq' || path === '/faq.html') {
    return { page: 'faq' };
  }
  if (path === '/cart' || path === '/cart.html') {
    return { page: 'cart' };
  }
  if (path === '/auth' || path === '/auth.html') {
    return { page: 'auth' };
  }
  if (path === '/admin' || path === '/admin.html') {
    return { page: 'admin' };
  }
  if (path === '/sell' || path === '/become-a-creator') {
    return { page: 'sell' };
  }
  if (path === '/creators') {
    return { page: 'creators' };
  }
  if (path.startsWith('/creator/')) {
    const slug = path.slice('/creator/'.length).replace(/[^a-z0-9-]/g, '');
    if (slug) return { page: 'creator', slug };
    return { page: 'creators' };
  }
  if (path === '/creator-dashboard' || path === '/seller-dashboard') {
    return { page: 'creator-dashboard' };
  }
  if (path === '/legal' || path === '/policies' || path === '/grievance') {
    return { page: 'legal', section: params.get('section') || undefined };
  }
  return { page: 'home' };
}

function buildRouteUrl(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'shop': {
      const search = new URLSearchParams();
      if (route.category) search.set('category', route.category);
      if (route.q) search.set('q', route.q);
      const qs = search.toString();
      return qs ? `/shop?${qs}` : '/shop';
    }
    case 'product':
      return `/product?id=${encodeURIComponent(route.id)}`;
    case 'about':
      return '/about';
    case 'faq':
      return '/faq';
    case 'cart':
      return '/cart';
    case 'auth':
      return '/auth';
    case 'admin':
      return '/admin';
    case 'sell':
      return '/sell';
    case 'creators':
      return '/creators';
    case 'creator':
      return `/creator/${encodeURIComponent(route.slug)}`;
    case 'creator-dashboard':
      return '/creator-dashboard';
    case 'legal':
      return route.section ? `/legal?section=${encodeURIComponent(route.section)}` : '/legal';
  }
}

export interface ProductInput {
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
}

export interface ReviewSubmissionInput {
  productId: string;
  orderId: string;
  itemIndex: number;
  rating: number;
  title: string;
  comment: string;
  reviewerName: string;
  reviewerCity?: string;
}

interface StoreContextValue {
  route: AppRoute;
  navigate: (route: AppRoute) => void;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  userProfile: UserProfile | null;
  userOrders: OrderRecord[];
  products: Product[];
  allProducts: Product[];
  productsLoading: boolean;
  catalogIsLive: boolean;
  approvedCreators: CreatorProfile[];
  myCreatorProfile: CreatorProfile | null;
  marketplaceSettings: MarketplaceSettings;
  refreshMarketplaceSettings: () => Promise<void>;
  reviews: ProductReview[];
  reviewStatsByProduct: Record<string, ProductRatingSummary>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartOriginalSubtotal: number;
  cartSavings: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  addToCart: (product: Product, qty?: number, openDrawer?: boolean) => void;
  updateCartQty: (productId: string, qty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  savedIds: string[];
  toggleSaved: (product: Product) => void;
  isSaved: (productId: string) => boolean;
  toasts: ToastMessage[];
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  saveUserProfile: (fields: Partial<UserProfile>) => Promise<void>;
  seedCatalogToFirestore: () => Promise<void>;
  createProduct: (input: ProductInput) => Promise<void>;
  updateProduct: (productId: string, input: ProductInput) => Promise<void>;
  toggleProductStock: (product: Product, nextStock: number) => Promise<void>;
  applyBulkDiscount: (discountPercent: number, category?: ProductCategory | 'All') => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  updateOrderStatus: (orderId: string, orderStatus: OrderStatus) => Promise<void>;
  submitVerifiedReview: (input: ReviewSubmissionInput) => Promise<void>;
  deleteVerifiedReview: (reviewId: string) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseLocationRoute());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userOrders, setUserOrders] = useState<OrderRecord[]>([]);

  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [approvedCreators, setApprovedCreators] = useState<CreatorProfile[]>([]);
  const [myCreatorProfile, setMyCreatorProfile] = useState<CreatorProfile | null>(null);
  const [marketplaceSettings, setMarketplaceSettings] = useState<MarketplaceSettings>(
    DEFAULT_MARKETPLACE_SETTINGS
  );

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is CartItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.productId === 'string' &&
            /^[a-zA-Z0-9_-]{1,128}$/.test(item.productId) &&
            typeof item.title === 'string' &&
            item.title.trim().length > 0 &&
            Number.isInteger(item.qty) &&
            item.qty >= 1 &&
            item.qty <= 99 &&
            typeof item.price === 'number' &&
            Number.isFinite(item.price) &&
            item.price > 0
        )
        .slice(0, 25)
        .map((item) => ({
          ...item,
          title: item.title.trim().slice(0, 140),
          imageUrl: sanitizeImageUrl(item.imageUrl) || '',
        }));
    } catch {
      return [];
    }
  });

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(SAVED_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed)
        ? parsed
            .filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id))
            .slice(0, 100)
        : [];
    } catch {
      return [];
    }
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    const nextUrl = buildRouteUrl(nextRoute);
    window.history.pushState({}, '', nextUrl);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocationRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota failures
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore storage quota failures
    }
  }, [savedIds]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUser.emailVerified) {
        setUserProfile(null);
        return;
      }

      const userPath = `users/${nextUser.uid}`;
      try {
        const userRef = doc(db, 'users', nextUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        } else {
          const initialProfile: UserProfile = {
            uid: nextUser.uid,
            displayName: (nextUser.displayName || nextUser.email?.split('@')[0] || 'Patron').slice(0, 100),
            email: (nextUser.email || '').slice(0, 160),
            phone: '',
            addressLine: '',
            city: '',
            state: '',
            pincode: '',
            role: 'customer',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, initialProfile);
          const createdSnap = await getDoc(userRef);
          if (createdSnap.exists()) {
            setUserProfile(createdSnap.data() as UserProfile);
          }
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.GET, userPath);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: Product[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<Product, 'id'>),
          isLocalSeed: false,
        }));
        setFirestoreProducts(loaded);
        setProductsLoading(false);
      },
      (error) => {
        setProductsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'products');
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const reviewsQuery = query(
      collection(db, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const unsubscribe = onSnapshot(
      reviewsQuery,
      (snapshot) => {
        const loaded: ProductReview[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<ProductReview, 'id'>),
        }));
        setReviews(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setUserOrders([]);
      return;
    }
    const ordersQuery = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const list: OrderRecord[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<OrderRecord, 'id'>),
        }));
        list.sort((a, b) => {
          const aSec = (a.createdAt as { seconds?: number })?.seconds || 0;
          const bSec = (b.createdAt as { seconds?: number })?.seconds || 0;
          return bSec - aSec;
        });
        setUserOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return () => unsubscribe();
  }, [authReady, user]);



  const reviewStatsByProduct = useMemo(() => {
    const totals: Record<string, { sum: number; count: number }> = {};
    for (const rev of reviews) {
      if (!rev.productId || typeof rev.rating !== 'number') continue;
      if (!totals[rev.productId]) {
        totals[rev.productId] = { sum: 0, count: 0 };
      }
      totals[rev.productId].sum += rev.rating;
      totals[rev.productId].count += 1;
    }
    const stats: Record<string, ProductRatingSummary> = {};
    for (const [productId, { sum, count }] of Object.entries(totals)) {
      stats[productId] = {
        average: Number((sum / count).toFixed(1)),
        count,
      };
    }
    return stats;
  }, [reviews]);

  // Public approved creators directory (zero PII)
  useEffect(() => {
    const creatorsQuery = query(
      collection(db, 'creators'),
      where('status', '==', 'approved'),
      limit(100)
    );
    const unsubscribe = onSnapshot(
      creatorsQuery,
      (snapshot) => {
        const list: CreatorProfile[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<CreatorProfile, 'id'>),
        }));
        setApprovedCreators(list);
      },
      (err) => {
        console.warn('Approved creators listener skipped:', err.message);
      }
    );
    return () => unsubscribe();
  }, []);

  // Current signed-in user's creator profile (pending, approved, or suspended)
  useEffect(() => {
    if (!authReady || !user) {
      setMyCreatorProfile(null);
      return;
    }
    const creatorRef = doc(db, 'creators', user.uid);
    const unsubscribe = onSnapshot(
      creatorRef,
      (snap) => {
        if (snap.exists()) {
          setMyCreatorProfile({
            id: snap.id,
            ...(snap.data() as Omit<CreatorProfile, 'id'>),
          });
        } else {
          setMyCreatorProfile(null);
        }
      },
      () => {
        setMyCreatorProfile(null);
      }
    );
    return () => unsubscribe();
  }, [authReady, user]);

  const refreshMarketplaceSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'marketplaceSettings', 'config'));
      if (snap.exists()) {
        const data = snap.data() as Partial<MarketplaceSettings>;
        setMarketplaceSettings({
          defaultCommissionPercent:
            typeof data.defaultCommissionPercent === 'number' ? data.defaultCommissionPercent : 5,
          joiningFeeINR: typeof data.joiningFeeINR === 'number' ? data.joiningFeeINR : 0,
          listingFeeINR: typeof data.listingFeeINR === 'number' ? data.listingFeeINR : 0,
          grievanceOfficerName:
            typeof data.grievanceOfficerName === 'string' && data.grievanceOfficerName.trim()
              ? data.grievanceOfficerName
              : DEFAULT_MARKETPLACE_SETTINGS.grievanceOfficerName,
          grievanceOfficerEmail:
            typeof data.grievanceOfficerEmail === 'string' && data.grievanceOfficerEmail.trim()
              ? data.grievanceOfficerEmail
              : DEFAULT_MARKETPLACE_SETTINGS.grievanceOfficerEmail,
          updatedAt: data.updatedAt,
        });
      }
    } catch {
      // Keep safe defaults
    }
  }, []);

  useEffect(() => {
    void refreshMarketplaceSettings();
  }, [refreshMarketplaceSettings]);

  const catalogIsLive = firestoreProducts.length > 0;
  const allProducts = useMemo(
    () => (catalogIsLive ? firestoreProducts : SEED_PRODUCTS),
    [catalogIsLive, firestoreProducts]
  );
  // Public storefront shows approved items + all legacy items without approvalStatus
  const products = useMemo(
    () =>
      allProducts.filter(
        (p) => !p.approvalStatus || p.approvalStatus === 'approved'
      ),
    [allProducts]
  );

  const isAdmin = Boolean(
    user && user.emailVerified && isAuthorizedAdminEmail(user.email)
  );

  // Keep cart line-item prices & discounts always synchronized with the live Firestore catalog
  const liveCart = useMemo<CartItem[]>(() => {
    if (products.length === 0) return cart;
    const byId = new Map(products.map((p) => [p.id, p]));
    return cart.map((item) => {
      const live = byId.get(item.productId);
      if (!live) return item;
      const validMrp =
        typeof live.originalPrice === 'number' && live.originalPrice > live.price
          ? live.originalPrice
          : undefined;
      return {
        ...item,
        title: live.title,
        price: live.price,
        originalPrice: validMrp,
        imageUrl: live.imageUrl || item.imageUrl,
        ...(live.creatorId ? { creatorId: live.creatorId } : {}),
        ...(live.creatorStoreSlug ? { creatorStoreSlug: live.creatorStoreSlug } : {}),
        ...(live.creatorStoreName ? { creatorStoreName: live.creatorStoreName } : {}),
      };
    });
  }, [cart, products]);

  const cartCount = useMemo(() => liveCart.reduce((sum, item) => sum + item.qty, 0), [liveCart]);
  const cartSubtotal = useMemo(
    () => liveCart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [liveCart]
  );
  const cartOriginalSubtotal = useMemo(
    () =>
      liveCart.reduce((sum, item) => {
        const unitMrp =
          typeof item.originalPrice === 'number' && item.originalPrice > item.price
            ? item.originalPrice
            : item.price;
        return sum + unitMrp * item.qty;
      }, 0),
    [liveCart]
  );
  const cartSavings = Math.max(0, cartOriginalSubtotal - cartSubtotal);

  const addToCart = useCallback(
    (product: Product, qty = 1, openDrawer = true) => {
      if (product.stock <= 0) {
        showToast('This edition is currently out of stock.', 'error');
        return;
      }
      const validMrp =
        typeof product.originalPrice === 'number' && product.originalPrice > product.price
          ? product.originalPrice
          : undefined;
      setCart((prev) => {
        const existing = prev.find((item) => item.productId === product.id);
        if (existing) {
          const nextQty = Math.min(product.stock, existing.qty + qty);
          return prev.map((item) =>
            item.productId === product.id
              ? { ...item, qty: nextQty, price: product.price, originalPrice: validMrp }
              : item
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            title: product.title,
            category: product.category,
            artisanOrigin: product.artisanOrigin,
            price: product.price,
            ...(validMrp ? { originalPrice: validMrp } : {}),
            imageUrl: product.imageUrl,
            qty: Math.min(product.stock, Math.max(1, qty)),
            ...(product.creatorId ? { creatorId: product.creatorId } : {}),
            ...(product.creatorStoreSlug ? { creatorStoreSlug: product.creatorStoreSlug } : {}),
            ...(product.creatorStoreName ? { creatorStoreName: product.creatorStoreName } : {}),
          },
        ];
      });
      showToast(`Added "${product.title}" to your bag.`, 'success');
      if (openDrawer) setDrawerOpen(true);
    },
    [showToast]
  );

  const updateCartQty = useCallback((productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, qty: Math.min(99, qty) } : item))
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleSaved = useCallback(
    (product: Product) => {
      setSavedIds((prev) => {
        const exists = prev.includes(product.id);
        const next = exists ? prev.filter((id) => id !== product.id) : [...prev, product.id];
        showToast(
          exists
            ? `Removed "${product.title}" from saved pieces.`
            : `Saved "${product.title}" to your shortlist.`,
          'info'
        );
        return next;
      });
    },
    [showToast]
  );

  const isSaved = useCallback(
    (productId: string) => savedIds.includes(productId),
    [savedIds]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      showToast(`Welcome to Vrindart, ${result.user.displayName || 'Patron'}.`, 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      showToast(message, 'error');
    }
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
          showToast('Please verify your email link before placing orders or editing profile.', 'info');
        } else {
          showToast(`Signed in as ${cred.user.email}.`, 'success');
        }
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          showToast(
            'Email/Password login is not enabled in Firebase Console yet. Please use Google Sign-In.',
            'error'
          );
        } else {
          showToast(err instanceof Error ? err.message : 'Sign-in failed.', 'error');
        }
      }
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim().slice(0, 100) });
        await sendEmailVerification(cred.user);
        showToast('Account created. A verification link has been sent to your email.', 'success');
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          showToast(
            'Email/Password sign-up is not enabled in Firebase Console yet. Please use Google Sign-In.',
            'error'
          );
        } else {
          showToast(err instanceof Error ? err.message : 'Registration failed.', 'error');
        }
      }
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setUserProfile(null);
    setUserOrders([]);
    showToast('You have signed out cleanly.', 'info');
    if (route.page === 'admin') {
      navigate({ page: 'home' });
    }
  }, [navigate, route.page, showToast]);

  const saveUserProfile = useCallback(
    async (fields: Partial<UserProfile>) => {
      if (!user) throw new Error('Sign in required.');
      const userPath = `users/${user.uid}`;
      const payload = {
        displayName: (fields.displayName || userProfile?.displayName || 'Patron').trim().slice(0, 100),
        phone: (fields.phone || '').trim().slice(0, 30),
        addressLine: (fields.addressLine || '').trim().slice(0, 250),
        city: (fields.city || '').trim().slice(0, 80),
        state: (fields.state || '').trim().slice(0, 80),
        pincode: (fields.pincode || '').trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'users', user.uid), payload);
        setUserProfile((prev) => (prev ? { ...prev, ...payload } : null));
        showToast('Saved shipping preferences.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    },
    [showToast, user, userProfile?.displayName]
  );

  const sanitizeProductPayload = (input: ProductInput) => {
    const rawGallery = Array.isArray(input.galleryImages) ? input.galleryImages : [];
    const cleanedGallery: string[] = [];
    for (const rawUrl of rawGallery) {
      const safe = sanitizeImageUrl(rawUrl).slice(0, 1000);
      if (safe && !cleanedGallery.includes(safe)) {
        cleanedGallery.push(safe);
      }
      if (cleanedGallery.length >= 8) break;
    }

    const safePrimary = sanitizeImageUrl(input.imageUrl).slice(0, 1000) || cleanedGallery[0] || '';
    if (!safePrimary) {
      throw new Error('Please provide a valid HTTP(S) or studio asset image URL.');
    }

    const finalGallery = [
      safePrimary,
      ...cleanedGallery.filter((url) => url !== safePrimary),
    ].slice(0, 8);

    const safePrice = Math.max(1, Math.min(50000000, Math.round(Number(input.price))));
    const rawOriginal = Number(input.originalPrice);
    const hasValidDiscount =
      Number.isFinite(rawOriginal) && rawOriginal > safePrice && rawOriginal <= 50000000;

    return {
      title: input.title.trim().slice(0, 140),
      subtitle: input.subtitle.trim().slice(0, 180),
      category: input.category,
      price: safePrice,
      originalPrice: hasValidDiscount ? Math.round(rawOriginal) : undefined,
      stock: Math.max(0, Math.min(100000, Math.round(Number(input.stock)))),
      description: input.description.trim().slice(0, 2000),
      dimensions: input.dimensions.trim().slice(0, 200),
      care: input.care.trim().slice(0, 500),
      imageUrl: safePrimary,
      galleryImages: finalGallery,
      artisanOrigin: input.artisanOrigin.trim().slice(0, 120),
      featured: Boolean(input.featured),
    };
  };

  const seedCatalogToFirestore = useCallback(async () => {
    if (!isAdmin) {
      showToast('Admin authorization required.', 'error');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const item of SEED_PRODUCTS) {
        const ref = doc(db, 'products', item.id);
        const gallery =
          item.galleryImages && item.galleryImages.length > 0
            ? item.galleryImages.slice(0, 8)
            : [item.imageUrl];
        batch.set(ref, {
          title: item.title,
          subtitle: item.subtitle,
          category: item.category,
          price: item.price,
          stock: item.stock,
          description: item.description,
          dimensions: item.dimensions,
          care: item.care,
          imageUrl: item.imageUrl,
          galleryImages: gallery,
          artisanOrigin: item.artisanOrigin,
          featured: item.featured,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Published curated Vrindart exhibition catalog to Firestore.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  }, [isAdmin, showToast]);

  const createProduct = useCallback(
    async (input: ProductInput) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const { originalPrice, ...base } = sanitizeProductPayload(input);
      const id = slugifyProductId(base.title);
      const path = `products/${id}`;
      try {
        await setDoc(doc(db, 'products', id), {
          ...base,
          ...(originalPrice !== undefined ? { originalPrice } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Created "${base.title}".`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [isAdmin, showToast]
  );

  const updateProduct = useCallback(
    async (productId: string, input: ProductInput) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const { originalPrice, ...base } = sanitizeProductPayload(input);
      const path = `products/${productId}`;
      try {
        await updateDoc(doc(db, 'products', productId), {
          ...base,
          originalPrice: originalPrice !== undefined ? originalPrice : deleteField(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated "${base.title}".`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isAdmin, showToast]
  );

  const applyBulkDiscount = useCallback(
    async (discountPercent: number, category: ProductCategory | 'All' = 'All') => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      if (!catalogIsLive) {
        showToast('Click "Publish Seed Catalog" first to apply live discounts.', 'info');
        return;
      }
      const pct = Math.max(0, Math.min(80, Math.round(Number(discountPercent) || 0)));
      const targets = firestoreProducts.filter((p) =>
        category === 'All' ? true : p.category === category
      );
      if (targets.length === 0) {
        showToast('No live products found for the selected category.', 'info');
        return;
      }
      try {
        const batch = writeBatch(db);
        let updatedCount = 0;
        for (const item of targets) {
          const baseMrp =
            typeof item.originalPrice === 'number' && item.originalPrice > item.price
              ? Math.round(item.originalPrice)
              : Math.round(item.price);
          const ref = doc(db, 'products', item.id);
          if (pct === 0) {
            if (item.originalPrice !== undefined) {
              batch.update(ref, {
                price: baseMrp,
                originalPrice: deleteField(),
                updatedAt: serverTimestamp(),
              });
              updatedCount += 1;
            }
          } else {
            const salePrice = Math.max(1, Math.round(baseMrp * (1 - pct / 100)));
            if (salePrice < baseMrp) {
              batch.update(ref, {
                price: salePrice,
                originalPrice: baseMrp,
                updatedAt: serverTimestamp(),
              });
              updatedCount += 1;
            }
          }
        }
        if (updatedCount === 0) {
          showToast('All matching products are already at the selected pricing.', 'info');
          return;
        }
        await batch.commit();
        showToast(
          pct === 0
            ? `Cleared discounts on ${updatedCount} ${updatedCount === 1 ? 'piece' : 'pieces'}.`
            : `Applied ${pct}% discount across ${updatedCount} ${
                updatedCount === 1 ? 'piece' : 'pieces'
              }.`,
          'success'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'products');
      }
    },
    [catalogIsLive, firestoreProducts, isAdmin, showToast]
  );

  const toggleProductStock = useCallback(
    async (product: Product, nextStock: number) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const cleanStock = Math.max(0, Math.min(100000, Math.round(nextStock)));
      const path = `products/${product.id}`;
      try {
        await updateDoc(doc(db, 'products', product.id), {
          stock: cleanStock,
          updatedAt: serverTimestamp(),
        });
        showToast(
          cleanStock === 0
            ? `"${product.title}" marked as Out of Stock.`
            : `"${product.title}" restocked (${cleanStock} units).`,
          cleanStock === 0 ? 'info' : 'success'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isAdmin, showToast]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const path = `products/${productId}`;
      try {
        await deleteDoc(doc(db, 'products', productId));
        showToast('Removed piece from catalog.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [isAdmin, showToast]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, orderStatus: OrderStatus) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const path = `orders/${orderId}`;
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          orderStatus,
          updatedAt: serverTimestamp(),
        });
        showToast(`Order #${orderId.slice(-6).toUpperCase()} marked as ${orderStatus}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isAdmin, showToast]
  );

  const submitVerifiedReview = useCallback(
    async (input: ReviewSubmissionInput) => {
      if (!user || !user.emailVerified) {
        throw new Error('Please sign in with a verified account to submit a review.');
      }
      const rating = Math.round(Number(input.rating));
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new Error('Please select a rating between 1 and 5 stars.');
      }
      const cleanTitle = input.title.trim().slice(0, 100);
      const cleanComment = input.comment.trim().slice(0, 1000);
      const cleanName = input.reviewerName.trim().slice(0, 80);
      const cleanCity = (input.reviewerCity || '').trim().slice(0, 60);

      if (cleanName.length < 2) {
        throw new Error('Please enter your display name (at least 2 characters).');
      }
      if (cleanTitle.length < 2) {
        throw new Error('Please add a short headline for your review.');
      }
      if (cleanComment.length < 5) {
        throw new Error('Please share a brief comment (at least 5 characters).');
      }

      const reviewId = `${input.orderId}_${input.itemIndex}`;
      const reviewRef = doc(db, 'reviews', reviewId);
      const path = `reviews/${reviewId}`;
      const existingReview = reviews.find((r) => r.id === reviewId);

      try {
        if (existingReview) {
          await updateDoc(reviewRef, {
            rating,
            title: cleanTitle,
            comment: cleanComment,
            reviewerName: cleanName,
            reviewerCity: cleanCity,
            updatedAt: serverTimestamp(),
          });
          showToast('Your verified review has been updated.', 'success');
        } else {
          await setDoc(reviewRef, {
            productId: input.productId,
            orderId: input.orderId,
            itemIndex: input.itemIndex,
            userId: user.uid,
            reviewerName: cleanName,
            reviewerCity: cleanCity,
            rating,
            title: cleanTitle,
            comment: cleanComment,
            verifiedPurchase: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('Thank you! Your verified buyer review is live.', 'success');
        }
      } catch (err) {
        handleFirestoreError(err, existingReview ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [reviews, showToast, user]
  );

  const deleteVerifiedReview = useCallback(
    async (reviewId: string) => {
      if (!user || !user.emailVerified) {
        throw new Error('Verified sign-in required.');
      }
      const path = `reviews/${reviewId}`;
      try {
        await deleteDoc(doc(db, 'reviews', reviewId));
        showToast('Review removed.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [showToast, user]
  );

  const value: StoreContextValue = {
    route,
    navigate,
    user,
    authReady,
    isAdmin,
    userProfile,
    userOrders,
    products,
    allProducts,
    productsLoading,
    catalogIsLive,
    approvedCreators,
    myCreatorProfile,
    marketplaceSettings,
    refreshMarketplaceSettings,
    reviews,
    reviewStatsByProduct,
    cart: liveCart,
    cartCount,
    cartSubtotal,
    cartOriginalSubtotal,
    cartSavings,
    drawerOpen,
    setDrawerOpen,
    searchOpen,
    setSearchOpen,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    savedIds,
    toggleSaved,
    isSaved,
    toasts,
    showToast,
    dismissToast,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    logout,
    saveUserProfile,
    seedCatalogToFirestore,
    createProduct,
    updateProduct,
    toggleProductStock,
    applyBulkDiscount,
    deleteProduct,
    updateOrderStatus,
    submitVerifiedReview,
    deleteVerifiedReview,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
