import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Layers,
  Package,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { useStore, type ProductInput } from '../context/StoreContext';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, formatTimestamp, sanitizeImageUrl } from '../lib/format';
import {
  ORDER_STATUSES,
  PRODUCT_CATEGORIES,
  type OrderRecord,
  type OrderStatus,
  type Product,
  type ProductCategory,
} from '../types';

const EMPTY_FORM: ProductInput = {
  title: '',
  subtitle: 'Hand-cast pure white cement edition',
  category: 'White Cement Idols',
  price: 699,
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
    catalogIsLive,
    signInWithGoogle,
    seedCatalogToFirestore,
    createProduct,
    updateProduct,
    toggleProductStock,
    deleteProduct,
    updateOrderStatus,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<'products' | 'orders'>('products');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductInput>(EMPTY_FORM);
  const [slideUrlInput, setSlideUrlInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setOrders([]);
      return;
    }
    setOrdersLoading(true);
    const unsubscribe = onSnapshot(
      collection(db, 'orders'),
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
        setOrders(list);
        setOrdersLoading(false);
      },
      (error) => {
        setOrdersLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return () => unsubscribe();
  }, [isAdmin]);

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
    setForm({
      title: product.title,
      subtitle: product.subtitle,
      category: product.category,
      price: product.price,
      stock: product.stock,
      description: product.description,
      dimensions: product.dimensions,
      care: product.care,
      imageUrl: product.imageUrl,
      galleryImages: existingGallery,
      artisanOrigin: product.artisanOrigin,
      featured: product.featured,
    });
    setSlideUrlInput('');
    setModalOpen(true);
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
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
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
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'orders'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>Orders & Fulfillment</span>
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
              <p className="text-xs text-[#6B655C]">Verified Revenue</p>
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
                          {formatINR(product.price)}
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
          ) : (
            <div className="bg-white border border-black/8">
              <div className="px-6 py-5 border-b border-black/8">
                <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                  Incoming Patron Orders
                </h2>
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
              ) : (
                <div className="divide-y divide-black/8">
                  {orders.map((order) => (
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
                        </div>
                        <p className="font-medium text-sm text-[#1C1A17]">
                          {order.customerName} ({order.customerPhone})
                        </p>
                        <p className="text-xs text-[#5C574F]">
                          {order.shippingAddress}, {order.city}, {order.state} {order.pincode}
                        </p>
                        <p className="text-xs text-[#47423B] pt-1">
                          {order.items.map((i) => `${i.title} × ${i.qty}`).join(', ')}
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                        <span className="text-base font-semibold text-[#1C1A17] tabular-nums">
                          {formatINR(order.totalAmount)}
                        </span>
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
                              {status}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Price (INR ₹)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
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
    </main>
  );
}
