import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Edit3,
  Layers,
  Package,
  Plus,
  Printer,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { useStore, type ProductInput } from '../context/StoreContext';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, formatTimestamp, getProductDiscount, sanitizeImageUrl } from '../lib/format';
import { IndiaPostLogo } from '../components/DeliveryBadges';
import {
  AdminCreatorsTab,
  AdminMarketplaceComplianceTab,
} from '../components/AdminMarketplaceTabs';
import {
  getShippingMethodLabel,
  ORDER_STATUSES,
  PRODUCT_CATEGORIES,
  type OrderRecord,
  type OrderStatus,
  type Product,
  type ProductCategory,
  type ProductReview,
} from '../types';

const EMPTY_FORM: ProductInput = {
  title: '',
  subtitle: 'Hand-cast pure white cement edition',
  category: 'White Cement Idols',
  price: 699,
  originalPrice: undefined,
  stock: 15,
  description: '',
  dimensions: '8.5 cm height × 6 cm width · Packed in 10 × 8 × 6 cm box',
  care: 'Dust gently with a dry soft cloth. Avoid prolonged water immersion.',
  imageUrl: '/assets/aistudio/slight-right-shift__1__cad184a2.jpg',
  galleryImages: ['/assets/aistudio/slight-right-shift__1__cad184a2.jpg'],
  artisanOrigin: 'Vrindart Studio · Muzaffarnagar, UP',
  featured: true,
};

const STUDIO_UPLOADED_IMAGES: { label: string; url: string }[] = [
  { label: 'Ganesh-Lakshmi Set', url: '/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg' },
  { label: 'Baby Ganesha Idol', url: '/assets/aistudio/file_00000000fd2082069f94c4055d58ec39_16d4c451.png' },
  { label: 'Raw White Cement Lakshmi', url: '/assets/aistudio/slight-right-shift__1__cad184a2.jpg' },
  { label: 'Mother & Calf Elephants', url: '/assets/aistudio/IMG_7948_8f0166e9.JPG' },
  { label: 'Royal Elephant (Gold)', url: '/assets/aistudio/20261122_103313_7b846618.jpg' },
  { label: 'Festive Altar Set', url: '/assets/aistudio/20261101_173942_35b728fe.jpg' },
  { label: 'Studio Painting Batch', url: '/assets/aistudio/20261031_085536_dc270c57.jpg' },
  { label: 'Packaging Guide', url: '/assets/aistudio/packaging_0e83c930.jpg' },
];

export function AdminPage() {
  const {
    user,
    authReady,
    isAdmin,
    products,
    allProducts,
    reviews,
    catalogIsLive,
    signInWithGoogle,
    seedCatalogToFirestore,
    createProduct,
    updateProduct,
    applyBulkDiscount,
    toggleProductStock,
    deleteProduct,
    updateOrderStatus,
    deleteVerifiedReview,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<'products' | 'orders' | 'reviews' | 'creators' | 'marketplace'>('products');
  const pendingCreatorProductsCount = useMemo(
    () => allProducts.filter((p) => !p.isLocalSeed && p.approvalStatus === 'pending').length,
    [allProducts]
  );
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductInput>(EMPTY_FORM);
  const [slideUrlInput, setSlideUrlInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteReviewTarget, setDeleteReviewTarget] = useState<ProductReview | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | OrderStatus>('ALL');

  const [bulkCategory, setBulkCategory] = useState<ProductCategory | 'All'>('All');
  const [bulkPercent, setBulkPercent] = useState<number>(15);
  const [bulkApplying, setBulkApplying] = useState(false);
  const [discountPercentInput, setDiscountPercentInput] = useState<string>('');

  const [orderSection, setOrderSection] = useState<'active' | 'completed'>('active');
  const [markAllCompletedOpen, setMarkAllCompletedOpen] = useState(false);
  const [markingAllCompleted, setMarkingAllCompleted] = useState(false);

  useEffect(() => {
    if (!authReady || !isAdmin) {
      setOrders([]);
      return;
    }
    setOrdersLoading(true);
    const ordersQuery = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const list: OrderRecord[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<OrderRecord, 'id'>),
        }));
        setOrders(list);
        setOrdersLoading(false);
      },
      (error) => {
        setOrdersLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return () => unsubscribe();
  }, [authReady, isAdmin]);

  const activeOrders = useMemo(
    () => orders.filter((ord) => ord.orderStatus !== 'Delivered'),
    [orders]
  );

  const completedOrders = useMemo(
    () => orders.filter((ord) => ord.orderStatus === 'Delivered'),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const baseList = orderSection === 'completed' ? completedOrders : activeOrders;
    const term = orderSearch.trim().toLowerCase();
    return baseList.filter((ord) => {
      if (
        orderSection === 'active' &&
        orderStatusFilter !== 'ALL' &&
        ord.orderStatus !== orderStatusFilter
      ) {
        return false;
      }
      if (!term) return true;
      const hay = [
        ord.id,
        ord.id.slice(-8),
        ord.customerName,
        ord.customerPhone,
        ord.customerEmail,
        ord.city,
        ord.pincode,
        ord.razorpayPaymentId,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(term);
    });
  }, [activeOrders, completedOrders, orderSection, orderSearch, orderStatusFilter]);

  const totalRevenue = useMemo(
    () => orders.reduce((sum, ord) => sum + (Number(ord.totalAmount) || 0), 0),
    [orders]
  );
  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= 5).length,
    [products]
  );

  if (!authReady) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-16">
        <div className="h-64 skeleton-shimmer border border-black/8" />
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 py-20">
        <div className="bg-white border border-black/10 p-8 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#C5A059] mx-auto" />
          <h1 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Studio Admin Access Required
          </h1>
          <p className="text-sm text-[#5C574F] leading-relaxed">
            This console is restricted exclusively to the verified Vrindart administrator account (
            <span className="font-medium text-[#1C1A17]">{ADMIN_EMAIL}</span>) and enforced via
            Firestore Security Rules.
          </p>
          {!user ? (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
            >
              Sign In as Admin
            </button>
          ) : (
            <p className="text-xs text-[#8C2F2F]">
              Currently signed in as {user.email}. Switch to the authorized admin account to manage
              catalog & orders.
            </p>
          )}
        </div>
      </main>
    );
  }

  const openAddModal = () => {
    setEditingProductId(null);
    setForm(EMPTY_FORM);
    setDiscountPercentInput('');
    setSlideUrlInput('');
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    if (product.isLocalSeed) {
      showToast('Click "Publish Seed Catalog" first to edit or mark items Out of Stock.', 'info');
      return;
    }
    setEditingProductId(product.id);
    const existingGallery =
      product.galleryImages && product.galleryImages.length > 0
        ? product.galleryImages
        : [product.imageUrl];
    const discountInfo = getProductDiscount(product);
    setForm({
      title: product.title,
      subtitle: product.subtitle,
      category: product.category,
      price: product.price,
      originalPrice: discountInfo.hasDiscount ? discountInfo.originalPrice ?? undefined : undefined,
      stock: product.stock,
      description: product.description,
      dimensions: product.dimensions,
      care: product.care,
      imageUrl: product.imageUrl,
      galleryImages: existingGallery,
      artisanOrigin: product.artisanOrigin,
      featured: product.featured,
    });
    setDiscountPercentInput(discountInfo.hasDiscount ? String(discountInfo.discountPercent) : '');
    setSlideUrlInput('');
    setModalOpen(true);
  };

  const applyModalDiscountPercent = (rawPct: number) => {
    const pct = Math.max(0, Math.min(90, Math.round(rawPct)));
    if (pct === 0) {
      setDiscountPercentInput('');
      setForm((f) => ({
        ...f,
        price: f.originalPrice && f.originalPrice > f.price ? f.originalPrice : f.price,
        originalPrice: undefined,
      }));
      return;
    }
    setDiscountPercentInput(String(pct));
    setForm((f) => {
      const baseMrp =
        typeof f.originalPrice === 'number' && f.originalPrice > f.price
          ? f.originalPrice
          : f.price;
      if (!baseMrp || baseMrp <= 0) return f;
      const nextPrice = Math.max(1, Math.round(baseMrp * (1 - pct / 100)));
      return {
        ...f,
        originalPrice: nextPrice < baseMrp ? baseMrp : undefined,
        price: nextPrice,
      };
    });
  };

  const handleBulkDiscountSubmit = async (pct: number) => {
    setBulkApplying(true);
    try {
      await applyBulkDiscount(pct, bulkCategory);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update discounts.', 'error');
    } finally {
      setBulkApplying(false);
    }
  };

  const addSlideUrlToForm = (rawUrl: string) => {
    const clean = sanitizeImageUrl(rawUrl);
    if (!clean) {
      showToast('Enter a valid HTTPS image URL or studio asset path.', 'error');
      return;
    }
    setForm((prev) => {
      const current = Array.isArray(prev.galleryImages) ? prev.galleryImages : [];
      if (current.includes(clean)) {
        return { ...prev, imageUrl: prev.imageUrl || clean };
      }
      if (current.length >= 8) {
        showToast('Maximum 8 slide images allowed per product.', 'info');
        return prev;
      }
      return {
        ...prev,
        imageUrl: prev.imageUrl || clean,
        galleryImages: [...current, clean],
      };
    });
    setSlideUrlInput('');
  };

  const handleMarkAllActiveCompleted = async () => {
    if (!isAdmin || activeOrders.length === 0) return;
    setMarkingAllCompleted(true);
    try {
      const targets = [...activeOrders];
      for (let i = 0; i < targets.length; i += 400) {
        const chunk = targets.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const ord of chunk) {
          batch.update(doc(db, 'orders', ord.id), {
            orderStatus: 'Delivered',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      setMarkAllCompletedOpen(false);
      setOrderStatusFilter('ALL');
      setOrderSection('completed');
      showToast(
        `Moved ${targets.length} ${targets.length === 1 ? 'order' : 'orders'} to Completed.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'orders');
    } finally {
      setMarkingAllCompleted(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingProductId) {
        await updateProduct(editingProductId, form);
      } else {
        await createProduct(form);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = sanitizeImageUrl(form.imageUrl);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10 print:p-0 print:max-w-none">
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-8 items-start ${
          invoiceOrder ? 'print:hidden' : ''
        }`}
      >
        {/* Clean Sidebar */}
        <aside className="lg:col-span-3 bg-[#0D261F] text-[#FAF7F2] p-6 space-y-6">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#C5A059]">Studio Admin</p>
            <h1 className="font-serif text-2xl font-medium mt-1">Vrindart Console</h1>
            <p className="text-xs text-[#D5CFC4] mt-1 truncate">{user?.email}</p>
          </div>

          <nav className="space-y-1.5">
            <button
              type="button"
              onClick={() => setTab('products')}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'products'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Catalog Manager</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'orders'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <span className="flex items-center gap-3">
                <Package className="w-4 h-4" />
                <span>Orders & Fulfillment</span>
              </span>
              <span
                className={`text-xs tabular-nums ${
                  tab === 'orders' ? 'text-[#0D261F]' : 'text-[#D5CFC4]'
                }`}
              >
                {activeOrders.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('reviews')}
              className={`w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'reviews'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <span className="flex items-center gap-3">
                <Star className="w-4 h-4" />
                <span>Patron Reviews</span>
              </span>
              <span
                className={`text-xs tabular-nums ${
                  tab === 'reviews' ? 'text-[#0D261F]' : 'text-[#D5CFC4]'
                }`}
              >
                {reviews.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('creators')}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'creators'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>Creators &amp; KYC</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('marketplace')}
              className={`w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'marketplace'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <span className="flex items-center gap-3">
                <Scale className="w-4 h-4" />
                <span>Marketplace &amp; Rules</span>
              </span>
              {pendingCreatorProductsCount > 0 && (
                <span
                  className={`text-xs tabular-nums ${
                    tab === 'marketplace' ? 'text-[#0D261F]' : 'text-[#FDE68A]'
                  }`}
                >
                  {pendingCreatorProductsCount}
                </span>
              )}
            </button>
          </nav>

          {!catalogIsLive && (
            <div className="pt-4 border-t border-white/12 space-y-3">
              <p className="text-xs text-[#D5CFC4] leading-relaxed">
                Firestore catalog is currently empty. Publish the curated studio collection to
                enable live editing.
              </p>
              <button
                type="button"
                onClick={seedCatalogToFirestore}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-[#0D261F] text-xs font-semibold hover:bg-[#FAF7F2] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Publish Seed Catalog</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <section className="lg:col-span-9 space-y-8">
          {/* Overview KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-black/8 p-5">
              <p className="text-xs text-[#6B655C]">Active Pieces</p>
              <p className="font-serif text-2xl font-semibold text-[#1C1A17] mt-1 tabular-nums">
                {products.length}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-5">
              <p className="text-xs text-[#6B655C]">Low Stock (≤ 5)</p>
              <p className="font-serif text-2xl font-semibold text-[#1C1A17] mt-1 tabular-nums">
                {lowStockCount}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-5">
              <p className="text-xs text-[#6B655C]">Total Orders</p>
              <p className="font-serif text-2xl font-semibold text-[#1C1A17] mt-1 tabular-nums">
                {orders.length}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-5">
              <p className="text-xs text-[#6B655C]">Verified Store Revenue</p>
              <p className="font-serif text-2xl font-semibold text-[#0D261F] mt-1 tabular-nums">
                {formatINR(totalRevenue)}
              </p>
            </div>
          </div>

          {tab === 'products' ? (
            <div className="bg-white border border-black/8">
              <div className="px-6 py-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                    Catalog Inventory
                  </h2>
                  <p className="text-xs text-[#6B655C] mt-0.5">
                    {catalogIsLive
                      ? 'Synced live with Cloud Firestore'
                      : 'Displaying exhibition preview until published'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {!catalogIsLive && (
                    <button
                      type="button"
                      onClick={seedCatalogToFirestore}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#C5A059] bg-[#FAF7F2] text-[#0D261F] text-xs font-semibold hover:bg-[#F2ECE1] transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
                      <span>Publish Seed Catalog</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>Add New Piece</span>
                  </button>
                </div>
              </div>

              {/* Bulk Festival / Store-Wide Discount Bar */}
              <div className="px-6 py-4 bg-[#FAF7F2] border-b border-black/8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-2.5">
                  <Tag className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#1C1A17] uppercase tracking-[0.12em]">
                      Bulk Festival Discount
                    </p>
                    <p className="text-[11px] text-[#5C574F] mt-0.5">
                      Apply a store-wide or category offer in one click. Existing MRP is preserved so clearing restores full price.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkCategory}
                    onChange={(e) => setBulkCategory(e.target.value as ProductCategory | 'All')}
                    aria-label="Bulk discount category"
                    className="px-3 py-1.5 bg-white border border-black/14 text-xs font-medium text-[#1C1A17] focus:outline-none focus:border-[#0D261F]"
                  >
                    <option value="All">All Categories</option>
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <div className="inline-flex items-center bg-white border border-black/14">
                    <input
                      type="number"
                      min={1}
                      max={80}
                      value={bulkPercent}
                      onChange={(e) =>
                        setBulkPercent(Math.max(1, Math.min(80, Number(e.target.value) || 0)))
                      }
                      aria-label="Bulk discount percentage"
                      className="w-14 px-2 py-1.5 text-xs text-right tabular-nums focus:outline-none"
                    />
                    <span className="pr-2 text-xs text-[#6B655C]">%</span>
                  </div>

                  <div className="hidden sm:inline-flex items-center gap-1">
                    {[10, 15, 20, 25, 30].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBulkPercent(preset)}
                        className={`px-2 py-1.5 text-[11px] font-medium border transition-colors tabular-nums ${
                          bulkPercent === preset
                            ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                            : 'bg-white text-[#47423B] border-black/12 hover:border-[#0D261F]'
                        }`}
                      >
                        {preset}%
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={bulkApplying || !catalogIsLive}
                    onClick={() => handleBulkDiscountSubmit(bulkPercent)}
                    className="px-3.5 py-1.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    {bulkApplying ? 'Updating...' : 'Apply Sale'}
                  </button>
                  <button
                    type="button"
                    disabled={bulkApplying || !catalogIsLive}
                    onClick={() => handleBulkDiscountSubmit(0)}
                    className="px-3 py-1.5 bg-white border border-black/15 text-xs font-medium text-[#47423B] hover:border-[#8C2F2F] hover:text-[#8C2F2F] disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    Clear Discounts
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/8 text-xs text-[#6B655C] bg-[#FAF7F2]">
                      <th className="py-3.5 px-5 font-medium">Piece</th>
                      <th className="py-3.5 px-4 font-medium">Category</th>
                      <th className="py-3.5 px-4 font-medium">Price</th>
                      <th className="py-3.5 px-4 font-medium">Stock</th>
                      <th className="py-3.5 px-5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6 text-sm">
                    {products.map((product) => (
                      <tr key={product.id} className="hover:bg-[#FAF7F2]/60">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <img
                              src={product.imageUrl}
                              alt={product.title}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 object-cover bg-[#F2ECE1] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-[#1C1A17] truncate max-w-[220px]">
                                {product.title}
                              </p>
                              <p className="text-xs text-[#6B655C] truncate">
                                {product.artisanOrigin}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#47423B] whitespace-nowrap">
                          {product.category}
                        </td>
                        <td className="py-3.5 px-4 font-medium tabular-nums whitespace-nowrap">
                          {(() => {
                            const disc = getProductDiscount(product);
                            return (
                              <div className="flex flex-col">
                                <span className="text-[#1C1A17]">{formatINR(product.price)}</span>
                                {disc.hasDiscount && disc.originalPrice !== null && (
                                  <span className="inline-flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[11px] text-[#787269] line-through font-normal">
                                      {formatINR(disc.originalPrice)}
                                    </span>
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-[#0D261F] text-[#C5A059] tracking-wide">
                                      {disc.discountPercent}% OFF
                                    </span>
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-4 text-xs tabular-nums whitespace-nowrap">
                          {product.stock <= 0 ? (
                            <span className="text-[#8C2F2F] font-medium">Out of Stock</span>
                          ) : (
                            <span>{product.stock} units</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(product.isLocalSeed)}
                              onClick={() =>
                                toggleProductStock(product, product.stock > 0 ? 0 : 10)
                              }
                              className={`px-2.5 py-1.5 text-[11px] font-medium border transition-colors disabled:opacity-40 ${
                                product.stock > 0
                                  ? 'border-black/12 text-[#47423B] hover:border-[#8C2F2F] hover:text-[#8C2F2F]'
                                  : 'border-[#0D261F] bg-[#0D261F] text-[#FAF7F2] hover:bg-[#163B30]'
                              }`}
                            >
                              {product.stock > 0 ? 'Mark Out of Stock' : 'Restock (10)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              aria-label={`Edit ${product.title}`}
                              className="p-2 text-[#47423B] hover:text-[#0D261F] border border-black/10"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(product.isLocalSeed)}
                              onClick={() => setDeleteTarget(product)}
                              aria-label={`Delete ${product.title}`}
                              className="p-2 text-[#787269] hover:text-[#8C2F2F] disabled:opacity-40 border border-black/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'orders' ? (
            <div className="bg-white border border-black/8">
              <div className="px-6 py-5 border-b border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                    {orderSection === 'active' ? 'Active Orders' : 'Completed Orders Archive'}
                  </h2>
                  <p className="text-xs text-[#6B655C] mt-0.5">
                    {orderSection === 'active'
                      ? 'Orders in progress. Mark any order Delivered / Completed to archive it safely with full details.'
                      : 'Permanent record of all completed orders. Every customer detail, payment ID, and bill stays saved.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#787269] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Order #, patron, phone..."
                      aria-label="Search orders"
                      className="pl-8 pr-3 py-1.5 bg-[#FAF7F2] border border-black/15 text-xs text-[#1C1A17] w-48 focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  {orderSection === 'active' && (
                    <select
                      value={orderStatusFilter}
                      onChange={(e) =>
                        setOrderStatusFilter(e.target.value as 'ALL' | OrderStatus)
                      }
                      aria-label="Filter active orders by status"
                      className="px-3 py-1.5 bg-[#FAF7F2] border border-black/15 text-xs font-medium text-[#1C1A17] focus:outline-none focus:border-[#0D261F]"
                    >
                      <option value="ALL">All Active</option>
                      {ORDER_STATUSES.filter((status) => status !== 'Delivered').map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  )}
                  {orderSection === 'active' && activeOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMarkAllCompletedOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#0D261F]/30 text-[#0D261F] text-xs font-medium hover:bg-[#0D261F] hover:text-[#FAF7F2] transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Move All to Completed</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Active / Completed Sub-Tabs */}
              <div className="px-6 bg-[#FAF7F2] border-b border-black/8 flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => {
                    setOrderSection('active');
                    setOrderStatusFilter('ALL');
                  }}
                  className={`py-3 text-xs font-semibold uppercase tracking-[0.12em] border-b-2 transition-colors flex items-center gap-2 ${
                    orderSection === 'active'
                      ? 'border-[#0D261F] text-[#0D261F]'
                      : 'border-transparent text-[#6B655C] hover:text-[#1C1A17]'
                  }`}
                >
                  <span>Active</span>
                  <span className="tabular-nums px-1.5 py-0.5 bg-white border border-black/10 text-[10px]">
                    {activeOrders.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderSection('completed');
                    setOrderStatusFilter('ALL');
                  }}
                  className={`py-3 text-xs font-semibold uppercase tracking-[0.12em] border-b-2 transition-colors flex items-center gap-2 ${
                    orderSection === 'completed'
                      ? 'border-[#0D261F] text-[#0D261F]'
                      : 'border-transparent text-[#6B655C] hover:text-[#1C1A17]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#8E6F36]" />
                  <span>Completed</span>
                  <span className="tabular-nums px-1.5 py-0.5 bg-white border border-black/10 text-[10px]">
                    {completedOrders.length}
                  </span>
                </button>
              </div>

              {ordersLoading ? (
                <div className="p-6 space-y-3">
                  <div className="h-14 skeleton-shimmer" />
                  <div className="h-14 skeleton-shimmer" />
                </div>
              ) : orders.length === 0 ? (
                <div className="p-12 text-center text-sm text-[#5C574F]">
                  No verified orders have been placed yet.
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="p-12 text-center text-sm text-[#5C574F]">
                  {orderSection === 'active'
                    ? orderSearch.trim() || orderStatusFilter !== 'ALL'
                      ? 'No active orders match your current search or filter.'
                      : 'All orders are completed! Switch to the Completed tab to view their saved records.'
                    : orderSearch.trim()
                      ? 'No completed orders match your search.'
                      : 'No completed orders yet. Mark an active order as Delivered to move it here.'}
                </div>
              ) : (
                <div className="divide-y divide-black/8">
                  {filteredOrders.map((order) => {
                    const isCompleted = order.orderStatus === 'Delivered';
                    return (
                      <div
                        key={order.id}
                        className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B655C]">
                            <span className="font-semibold text-[#1C1A17] tabular-nums">
                              #{order.id.slice(-8).toUpperCase()}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatTimestamp(order.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{order.razorpayPaymentId}</span>
                            {isCompleted && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0D261F] text-[#C5A059] text-[10px] font-semibold uppercase tracking-wide">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Completed</span>
                              </span>
                            )}
                          </div>
                          <p className="font-medium text-sm text-[#1C1A17]">
                            {order.customerName} ({order.customerPhone})
                          </p>
                          <p className="text-xs text-[#5C574F]">
                            {order.customerEmail} · {order.shippingAddress}, {order.city},{' '}
                            {order.state} {order.pincode}
                          </p>
                          <p className="text-xs text-[#47423B] pt-1 flex flex-wrap items-center gap-1.5">
                            <span>{order.items.map((i) => `${i.title} × ${i.qty}`).join(', ')}</span>
                            {(order.shippingMethod || typeof order.shippingCost === 'number') && (
                              <span className="inline-flex items-center gap-1.5 text-[#0D261F] font-medium">
                                <span aria-hidden="true">·</span>
                                {order.shippingMethod === 'india_post' && <IndiaPostLogo compact />}
                                <span>
                                  {getShippingMethodLabel(order.shippingMethod)} (
                                  {formatINR(order.shippingCost ?? 0)})
                                </span>
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0">
                          <span className="text-base font-semibold text-[#1C1A17] tabular-nums">
                            {formatINR(order.totalAmount)}
                          </span>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <select
                              value={order.orderStatus}
                              onChange={(e) =>
                                updateOrderStatus(order.id, e.target.value as OrderStatus)
                              }
                              aria-label={`Update status for order ${order.id}`}
                              className="px-3 py-1.5 bg-[#FAF7F2] border border-black/15 text-xs font-medium text-[#1C1A17] focus:outline-none focus:border-[#0D261F]"
                            >
                              {ORDER_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {status === 'Delivered' ? 'Delivered (Completed)' : status}
                                </option>
                              ))}
                            </select>
                            {!isCompleted && (
                              <button
                                type="button"
                                onClick={() => updateOrderStatus(order.id, 'Delivered')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#0D261F]/25 text-[#0D261F] text-xs font-medium hover:bg-[#F2ECE1] transition-colors whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#8E6F36]" />
                                <span>Mark Completed</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors whitespace-nowrap"
                            >
                              <Printer className="w-3.5 h-3.5 text-[#C5A059]" />
                              <span>Print Bill</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : tab === 'reviews' ? (
            <div className="bg-white border border-black/8">
              <div className="px-6 py-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                    Verified Patron Reviews
                  </h2>
                  <p className="text-xs text-[#6B655C] mt-0.5">
                    Every rating here is cryptographically tied to a verified Razorpay order. Remove
                    spam or inappropriate submissions if needed.
                  </p>
                </div>
                <span className="text-xs font-medium text-[#0D261F] bg-[#FAF7F2] border border-black/10 px-3 py-1.5 tabular-nums">
                  {reviews.length} Verified {reviews.length === 1 ? 'Review' : 'Reviews'}
                </span>
              </div>

              {reviews.length === 0 ? (
                <div className="p-12 text-center text-sm text-[#5C574F]">
                  No verified customer ratings have been submitted yet.
                </div>
              ) : (
                <div className="divide-y divide-black/8">
                  {reviews.map((rev) => {
                    const matchedProduct = products.find((p) => p.id === rev.productId);
                    return (
                      <div
                        key={rev.id}
                        className="p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5 text-xs">
                            <span className="inline-flex items-center gap-0.5 text-[#C5A059]">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-3.5 h-3.5 ${
                                    star <= rev.rating
                                      ? 'fill-[#C5A059] text-[#C5A059]'
                                      : 'text-[#D5CFC4]'
                                  }`}
                                />
                              ))}
                            </span>
                            <span className="font-semibold text-[#1C1A17]">
                              {rev.rating}/5
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#0D261F] font-medium">
                              <BadgeCheck className="w-3.5 h-3.5 text-[#8E6F36]" />
                              <span>Verified Buyer</span>
                            </span>
                            <span className="text-[#6B655C]">
                              Order #{rev.orderId.slice(-8).toUpperCase()}
                            </span>
                            <span className="text-[#6B655C]">
                              {formatTimestamp(rev.createdAt)}
                            </span>
                          </div>

                          <p className="text-xs font-medium text-[#8E6F36]">
                            Piece: {matchedProduct ? matchedProduct.title : rev.productId}
                          </p>

                          <div>
                            <h3 className="font-medium text-sm text-[#1C1A17]">
                              {rev.title}
                            </h3>
                            <p className="text-sm text-[#47423B] leading-relaxed mt-1">
                              {rev.comment}
                            </p>
                          </div>

                          <p className="text-xs text-[#6B655C]">
                            {rev.reviewerName}
                            {rev.reviewerCity ? ` · ${rev.reviewerCity}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setDeleteReviewTarget(rev)}
                          aria-label={`Delete review by ${rev.reviewerName}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-black/12 text-xs text-[#787269] hover:text-[#8C2F2F] hover:border-[#8C2F2F] transition-colors shrink-0 self-start"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : tab === 'creators' ? (
            <AdminCreatorsTab />
          ) : (
            <AdminMarketplaceComplianceTab />
          )}
        </section>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 bg-[#0D261F]/50 backdrop-blur-[2px]"
          />
          <form
            onSubmit={handleSaveProduct}
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF7F2] border border-black/12 p-6 sm:p-8 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between pb-4 border-b border-black/10">
              <h3 className="font-serif text-2xl font-medium text-[#1C1A17]">
                {editingProductId ? 'Edit Edition' : 'Add Handcrafted Edition'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#5C574F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Title</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Subtitle</label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={form.subtitle}
                  onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as ProductCategory }))
                  }
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Stock</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm((f) => ({ ...f, stock: Number(e.target.value) }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            {/* Pricing & Discount Two-Way Calculator */}
            <div className="bg-white border border-black/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D261F] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Pricing &amp; Discount</span>
                </p>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => applyModalDiscountPercent(0)}
                    className="px-2 py-1 text-[10px] font-medium border border-black/12 text-[#5C574F] hover:border-[#8C2F2F] hover:text-[#8C2F2F]"
                  >
                    Clear
                  </button>
                  {[10, 15, 20, 25, 30].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyModalDiscountPercent(pct)}
                      className={`px-2 py-1 text-[10px] font-medium border tabular-nums transition-colors ${
                        Number(discountPercentInput) === pct
                          ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                          : 'bg-[#FAF7F2] text-[#47423B] border-black/12 hover:border-[#0D261F]'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#47423B] mb-1">
                    Original Price / MRP (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Optional"
                    value={form.originalPrice ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (!raw) {
                        setDiscountPercentInput('');
                        setForm((f) => ({ ...f, originalPrice: undefined }));
                        return;
                      }
                      const mrp = Math.max(0, Number(raw));
                      setForm((f) => {
                        const pct =
                          mrp > 0 && f.price > 0 && mrp > f.price
                            ? Math.round(((mrp - f.price) / mrp) * 100)
                            : 0;
                        setDiscountPercentInput(pct > 0 ? String(pct) : '');
                        return { ...f, originalPrice: mrp || undefined };
                      });
                    }}
                    className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#47423B] mb-1">
                    Discount (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    placeholder="0"
                    value={discountPercentInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (!raw) {
                        applyModalDiscountPercent(0);
                        return;
                      }
                      const pct = Math.max(0, Math.min(90, Math.round(Number(raw) || 0)));
                      if (pct === 0) {
                        applyModalDiscountPercent(0);
                        return;
                      }
                      setDiscountPercentInput(String(pct));
                      setForm((f) => {
                        const baseMrp =
                          typeof f.originalPrice === 'number' && f.originalPrice > f.price
                            ? f.originalPrice
                            : f.price;
                        if (!baseMrp) return f;
                        const nextPrice = Math.max(1, Math.round(baseMrp * (1 - pct / 100)));
                        return {
                          ...f,
                          originalPrice: nextPrice < baseMrp ? baseMrp : undefined,
                          price: nextPrice,
                        };
                      });
                    }}
                    className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#47423B] mb-1">
                    Selling Price (INR ₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.price}
                    onChange={(e) => {
                      const selling = Number(e.target.value);
                      setForm((f) => {
                        const mrp = typeof f.originalPrice === 'number' ? f.originalPrice : 0;
                        if (mrp > selling && selling > 0) {
                          setDiscountPercentInput(String(Math.round(((mrp - selling) / mrp) * 100)));
                        } else {
                          setDiscountPercentInput('');
                        }
                        return { ...f, price: selling };
                      });
                    }}
                    className="w-full px-3 py-2 bg-[#FAF7F2] border border-[#0D261F]/40 text-sm font-semibold text-[#0D261F] tabular-nums focus:outline-none focus:border-[#0D261F]"
                  />
                </div>
              </div>

              {(() => {
                const previewDiscount = getProductDiscount(form);
                if (previewDiscount.hasDiscount && previewDiscount.originalPrice !== null) {
                  return (
                    <div className="px-3 py-2 bg-[#F2ECE1] border border-[#C5A059]/40 text-xs text-[#0D261F] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                      <span>
                        Customer pays <strong>{formatINR(previewDiscount.salePrice)}</strong>{' '}
                        <span className="line-through text-[#6B655C]">
                          {formatINR(previewDiscount.originalPrice)}
                        </span>
                      </span>
                      <span className="font-semibold">
                        Saves {formatINR(previewDiscount.savingsAmount)} ({previewDiscount.discountPercent}% Off)
                      </span>
                    </div>
                  );
                }
                if (typeof form.originalPrice === 'number' && form.originalPrice > 0 && form.originalPrice <= form.price) {
                  return (
                    <p className="text-[11px] text-[#8C2F2F]">
                      MRP must be higher than Selling Price to display a discount (otherwise MRP will be omitted on save).
                    </p>
                  );
                }
                return (
                  <p className="text-[11px] text-[#6B655C]">
                    Selling Price is the final authoritative INR amount charged at Razorpay checkout.
                  </p>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Artisan Origin
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.artisanOrigin}
                  onChange={(e) => setForm((f) => ({ ...f, artisanOrigin: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Dimensions & Weight
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={form.dimensions}
                  onChange={(e) => setForm((f) => ({ ...f, dimensions: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Primary Image URL (HTTPS or studio asset path)
                </label>
                <div className="flex gap-3 items-center">
                  <input
                    type="text"
                    required
                    maxLength={1000}
                    value={form.imageUrl}
                    onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                    className="flex-1 px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                  />
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Live preview"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 object-cover border border-black/10 bg-[#F2ECE1] shrink-0"
                    />
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {STUDIO_UPLOADED_IMAGES.map((preset) => {
                    const inGallery = (form.galleryImages || []).includes(preset.url);
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => addSlideUrlToForm(preset.url)}
                        className={`px-2.5 py-1 text-[11px] border transition-colors ${
                          form.imageUrl === preset.url || inGallery
                            ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                            : 'bg-white text-[#47423B] border-black/12 hover:border-[#0D261F]'
                        }`}
                      >
                        + {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-black/8 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#47423B]">
                    Multi-Image Slide Gallery ({(form.galleryImages || []).length}/8 slides)
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={slideUrlInput}
                    onChange={(e) => setSlideUrlInput(e.target.value)}
                    placeholder="Paste extra photo URL (https://...) and click Add Slide"
                    className="flex-1 px-3 py-2 bg-white border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
                  />
                  <button
                    type="button"
                    onClick={() => addSlideUrlToForm(slideUrlInput)}
                    className="px-3.5 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] whitespace-nowrap shrink-0"
                  >
                    + Add Slide
                  </button>
                </div>

                {(form.galleryImages || []).length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {(form.galleryImages || []).map((slideUrl, idx) => {
                      const safeSlide = sanitizeImageUrl(slideUrl);
                      const isPrimary = form.imageUrl === slideUrl;
                      return (
                        <div
                          key={`${slideUrl}-${idx}`}
                          className={`bg-white border p-1.5 space-y-1.5 ${
                            isPrimary ? 'border-[#0D261F] ring-1 ring-[#0D261F]' : 'border-black/12'
                          }`}
                        >
                          <div className="relative aspect-[4/3] bg-[#F2ECE1] overflow-hidden">
                            {safeSlide && (
                              <img
                                src={safeSlide}
                                alt={`Slide ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            )}
                            <button
                              type="button"
                              aria-label={`Remove slide ${idx + 1}`}
                              onClick={() =>
                                setForm((f) => {
                                  const next = (f.galleryImages || []).filter((_, i) => i !== idx);
                                  return {
                                    ...f,
                                    galleryImages: next,
                                    imageUrl: f.imageUrl === slideUrl ? next[0] || '' : f.imageUrl,
                                  };
                                })
                              }
                              className="absolute top-1 right-1 p-1 bg-[#1C1A17]/80 text-white hover:bg-[#8C2F2F]"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            <span className="text-[#5C574F] font-medium">Slide {idx + 1}</span>
                            {isPrimary ? (
                              <span className="text-[#0D261F] font-semibold">Primary</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setForm((f) => ({ ...f, imageUrl: slideUrl }))}
                                className="text-[#8E6F36] hover:underline"
                              >
                                Set Primary
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">Description</label>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={2000}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Care & Preservation
              </label>
              <input
                type="text"
                required
                maxLength={500}
                value={form.care}
                onChange={(e) => setForm((f) => ({ ...f, care: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#1C1A17]">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
                className="accent-[#0D261F]"
              />
              <span>Feature on Homepage Showcase</span>
            </label>

            <div className="pt-4 border-t border-black/10 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-5 py-2.5 border border-black/15 text-sm text-[#47423B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
              >
                {saving ? 'Saving...' : editingProductId ? 'Save Changes' : 'Create Piece'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            onClick={() => setDeleteTarget(null)}
            className="fixed inset-0 bg-[#0D261F]/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 max-w-sm w-full bg-[#FAF7F2] border border-black/12 p-6 space-y-4 shadow-2xl">
            <h3 className="font-serif text-xl font-medium text-[#1C1A17]">
              Delete “{deleteTarget.title}”?
            </h3>
            <p className="text-sm text-[#5C574F]">
              This permanently removes the piece from your Firestore storefront catalog.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-black/15 text-sm text-[#47423B]"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  await deleteProduct(target.id);
                }}
                className="px-4 py-2 bg-[#8C2F2F] text-white text-sm font-medium"
              >
                Delete Piece
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Review Confirmation Modal */}
      {deleteReviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            onClick={() => setDeleteReviewTarget(null)}
            className="fixed inset-0 bg-[#0D261F]/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 max-w-sm w-full bg-[#FAF7F2] border border-black/12 p-6 space-y-4 shadow-2xl">
            <h3 className="font-serif text-xl font-medium text-[#1C1A17]">
              Remove Review by {deleteReviewTarget.reviewerName}?
            </h3>
            <p className="text-sm text-[#5C574F]">
              This permanently removes this verified review from public product pages.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteReviewTarget(null)}
                className="px-4 py-2 border border-black/15 text-sm text-[#47423B]"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = deleteReviewTarget;
                  setDeleteReviewTarget(null);
                  await deleteVerifiedReview(target.id);
                }}
                className="px-4 py-2 bg-[#8C2F2F] text-white text-sm font-medium"
              >
                Remove Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move All Active Orders to Completed Confirmation Modal */}
      {markAllCompletedOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            onClick={() => {
              if (!markingAllCompleted) setMarkAllCompletedOpen(false);
            }}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10 max-w-md w-full bg-[#FAF7F2] border border-black/15 p-6 space-y-4 shadow-2xl">
            <h3 className="font-serif text-xl font-medium text-[#1C1A17]">
              Move All Active Orders to Completed?
            </h3>
            <p className="text-sm text-[#5C574F] leading-relaxed">
              This will mark all <strong>{activeOrders.length} active</strong>{' '}
              {activeOrders.length === 1 ? 'order' : 'orders'} as <strong>Delivered</strong> and
              move them to your <strong>Completed</strong> tab. No order details will be deleted—all
              customer info, payment IDs, and printable bills stay saved safely.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={markingAllCompleted}
                onClick={() => setMarkAllCompletedOpen(false)}
                className="px-4 py-2 border border-black/15 text-sm text-[#47423B] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={markingAllCompleted}
                onClick={handleMarkAllActiveCompleted}
                className="px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:opacity-40"
              >
                {markingAllCompleted ? 'Moving...' : 'Move to Completed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Studio Bill / Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:static print:inset-auto print:p-0 print:block">
          <div
            onClick={() => setInvoiceOrder(null)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px] print:hidden"
          />
          <div className="relative z-10 w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white border border-black/15 shadow-2xl print:max-h-none print:overflow-visible print:max-w-none print:border-0 print:shadow-none">
            {/* Screen Toolbar */}
            <div className="sticky top-0 z-10 bg-[#FAF7F2] border-b border-black/10 px-6 py-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#8E6F36]">
                  Studio Billing Desk
                </p>
                <h3 className="font-serif text-lg font-medium text-[#1C1A17]">
                  Invoice #{invoiceOrder.id.slice(-8).toUpperCase()}
                </h3>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors"
                >
                  <Printer className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  aria-label="Close invoice preview"
                  className="p-2 border border-black/15 text-[#47423B] hover:bg-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Invoice Sheet */}
            <div id="vrindart-admin-invoice" className="print-invoice-sheet p-7 sm:p-10 space-y-8 bg-white text-[#1C1A17]">
              {/* Studio & Invoice Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-black/15">
                <div className="flex items-start gap-4">
                  <img
                    src="/assets/aistudio/file_0000000063288210ab1ff6f288beb711_70a89aad.png"
                    alt="Vrindart monogram"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-contain border border-[#C5A059]/40 bg-[#FAF7F2] p-1 shrink-0"
                  />
                  <div>
                    <h2 className="font-serif text-2xl font-semibold tracking-wide text-[#0D261F]">
                      VRINDART
                    </h2>
                    <p className="text-xs text-[#5C574F] mt-0.5">
                      Handcrafted White Cement Idols & Sacred Art
                    </p>
                    <p className="text-xs text-[#5C574F] mt-1">
                      Muzaffarnagar, Uttar Pradesh · PIN 251001, India
                    </p>
                    <p className="text-xs text-[#5C574F]">
                      vrindart.in · support@vrindart.in
                    </p>
                  </div>
                </div>

                <div className="sm:text-right space-y-1 text-xs">
                  <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#8E6F36]">
                    Customer Order Bill
                  </p>
                  <p className="text-base font-semibold text-[#1C1A17] tabular-nums">
                    Bill No: VRD-{invoiceOrder.id.slice(-8).toUpperCase()}
                  </p>
                  <p className="text-[#5C574F]">
                    Order Date: <span className="text-[#1C1A17] font-medium">{formatTimestamp(invoiceOrder.createdAt)}</span>
                  </p>
                  <p className="text-[#5C574F]">
                    Fulfillment Status:{' '}
                    <span className="text-[#0D261F] font-semibold">{invoiceOrder.orderStatus}</span>
                  </p>
                </div>
              </div>

              {/* Customer & Payment Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="p-4 bg-[#FAF7F2] border border-black/10 space-y-1.5">
                  <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6B655C]">
                    Billed & Shipped To
                  </p>
                  <p className="text-sm font-semibold text-[#1C1A17]">
                    {invoiceOrder.customerName}
                  </p>
                  <p className="text-[#47423B] leading-relaxed">
                    {invoiceOrder.shippingAddress}
                    <br />
                    {invoiceOrder.city}, {invoiceOrder.state} – {invoiceOrder.pincode}
                  </p>
                  <p className="text-[#47423B] pt-1">
                    Phone: <span className="font-medium text-[#1C1A17] tabular-nums">{invoiceOrder.customerPhone}</span>
                  </p>
                  <p className="text-[#47423B]">
                    Email: <span className="font-medium text-[#1C1A17]">{invoiceOrder.customerEmail}</span>
                  </p>
                </div>

                <div className="p-4 bg-[#FAF7F2] border border-black/10 space-y-1.5">
                  <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#6B655C]">
                    Payment & Transaction Reference
                  </p>
                  <p className="text-[#47423B]">
                    Gateway:{' '}
                    <span className="font-medium text-[#1C1A17]">
                      Razorpay ({invoiceOrder.paymentMethod === 'razorpay' ? 'Live Payment' : 'Verified Test Mode'})
                    </span>
                  </p>
                  <p className="text-[#47423B]">
                    Verification Status:{' '}
                    <span className="font-semibold text-[#0D261F] uppercase">
                      {invoiceOrder.paymentStatus}
                    </span>
                  </p>
                  <p className="text-[#47423B] break-all">
                    Payment ID:{' '}
                    <span className="font-medium text-[#1C1A17] tabular-nums">
                      {invoiceOrder.razorpayPaymentId}
                    </span>
                  </p>
                  <p className="text-[#47423B] break-all">
                    Gateway Order ID:{' '}
                    <span className="font-medium text-[#1C1A17] tabular-nums">
                      {invoiceOrder.razorpayOrderId}
                    </span>
                  </p>
                </div>
              </div>

              {/* Itemized Line Items */}
              <div className="border border-black/12 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0D261F] text-[#FAF7F2]">
                      <th className="py-3 px-4 font-medium w-10">#</th>
                      <th className="py-3 px-4 font-medium">Piece / Edition Description</th>
                      <th className="py-3 px-4 font-medium text-center w-20">Qty</th>
                      <th className="py-3 px-4 font-medium text-right w-28">Unit Price</th>
                      <th className="py-3 px-4 font-medium text-right w-32">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/10">
                    {invoiceOrder.items.map((item, idx) => (
                      <tr key={`${item.productId}-${idx}`}>
                        <td className="py-3 px-4 text-[#6B655C] tabular-nums">{idx + 1}</td>
                        <td className="py-3 px-4 font-medium text-[#1C1A17]">{item.title}</td>
                        <td className="py-3 px-4 text-center tabular-nums">{item.qty}</td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          {formatINR(item.price)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">
                          {formatINR(item.price * item.qty)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Invoice Totals */}
              {(() => {
                const itemsSubtotal =
                  invoiceOrder.subtotalAmount ??
                  invoiceOrder.items.reduce((sum, item) => sum + item.price * item.qty, 0);
                const deliveryCharge =
                  invoiceOrder.shippingCost ??
                  Math.max(0, invoiceOrder.totalAmount - itemsSubtotal);
                const deliveryLabel = invoiceOrder.shippingMethod
                  ? getShippingMethodLabel(invoiceOrder.shippingMethod)
                  : 'Cushioned Packing & Delivery';
                return (
                  <div className="flex justify-end">
                    <div className="w-full sm:w-80 space-y-2 text-xs">
                      <div className="flex justify-between text-[#5C574F]">
                        <span>Items Subtotal</span>
                        <span className="tabular-nums font-medium text-[#1C1A17]">
                          {formatINR(itemsSubtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[#5C574F]">
                        <span className="inline-flex items-center gap-1.5">
                          {invoiceOrder.shippingMethod === 'india_post' && <IndiaPostLogo compact />}
                          <span>{deliveryLabel}</span>
                        </span>
                        <span className="tabular-nums font-medium text-[#0D261F]">
                          {deliveryCharge === 0 ? 'Free (₹0)' : formatINR(deliveryCharge)}
                        </span>
                      </div>
                      <div className="pt-2.5 border-t border-black/15 flex justify-between items-baseline text-sm font-semibold text-[#1C1A17]">
                        <span>Grand Total Paid (INR)</span>
                        <span className="text-base text-[#0D261F] tabular-nums">
                          {formatINR(invoiceOrder.totalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Declaration & Policy Footer */}
              <div className="pt-6 border-t border-black/12 space-y-2 text-[11px] text-[#5C574F]">
                <p className="font-semibold text-[#1C1A17]">
                  Unboxing Video Policy: Any claim for transit damage or missing item refund/replacement is valid ONLY with a continuous, uncut 360° unboxing video starting from the sealed parcel.
                </p>
                {invoiceOrder.shippingMethod === 'india_post' && (
                  <p>
                    India Post Delivery Note: If doorstep delivery is missed or unavailable, please collect your parcel from the nearest Post Office with your tracking number & ID.
                  </p>
                )}
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[#6B655C]">
                  <p>
                    Handcrafted in Muzaffarnagar, Uttar Pradesh · Packed in multi-layer cushioned box.
                  </p>
                  <p>Verified digital bill · vrindart.in</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
