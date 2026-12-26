import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  MessageSquare,
  Package,
  Plus,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, formatTimestamp, sanitizeImageUrl, slugifyProductId } from '../lib/format';
import {
  PRODUCT_CATEGORIES,
  type CreatorKyc,
  type CustomOrderRequest,
  type Product,
  type ProductCategory,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

interface CreatorProductForm {
  title: string;
  subtitle: string;
  category: ProductCategory;
  price: number;
  originalPrice: string;
  stock: number;
  description: string;
  dimensions: string;
  care: string;
  imageUrl: string;
  galleryInput: string;
  videoUrl: string;
  artisanOrigin: string;
  madeToOrder: boolean;
  leadTimeDays: number;
  countryOfOrigin: string;
  hsnCode: string;
}

const EMPTY_PRODUCT_FORM: CreatorProductForm = {
  title: '',
  subtitle: 'Handcrafted small-batch edition',
  category: 'White Cement Idols',
  price: 799,
  originalPrice: '',
  stock: 10,
  description: '',
  dimensions: '10 cm height × 7 cm width',
  care: 'Dust gently with a dry soft cloth. Avoid harsh chemicals.',
  imageUrl: '',
  galleryInput: '',
  videoUrl: '',
  artisanOrigin: '',
  madeToOrder: false,
  leadTimeDays: 5,
  countryOfOrigin: 'India',
  hsnCode: '',
};

interface AiSuggestionResult {
  mode?: 'gemini' | 'formula';
  subtitle?: string;
  description?: string;
  care?: string;
  seoKeywords?: string[];
  suggestedPriceINR?: number;
  suggestedMrpINR?: number;
  pricingNote?: string;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function CreatorDashboardPage() {
  const {
    user,
    authReady,
    myCreatorProfile,
    allProducts,
    marketplaceSettings,
    signInWithGoogle,
    navigate,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<'products' | 'requests' | 'profile'>('products');
  const [kyc, setKyc] = useState<CreatorKyc | null>(null);
  const [customRequests, setCustomRequests] = useState<CustomOrderRequest[]>([]);

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<CreatorProductForm>(EMPTY_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);

  // AI copy & pricing assistant state
  const [aiMaterials, setAiMaterials] = useState('');
  const [aiCostINR, setAiCostINR] = useState('');
  const [aiHoursSpent, setAiHoursSpent] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiSuggestionResult | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  // Custom request response modal
  const [activeRequest, setActiveRequest] = useState<CustomOrderRequest | null>(null);
  const [replyStatus, setReplyStatus] = useState<'quoted' | 'accepted' | 'declined'>('quoted');
  const [quotedPrice, setQuotedPrice] = useState('');
  const [creatorReply, setCreatorReply] = useState('');
  const [savingReply, setSavingReply] = useState(false);

  // Store profile editor state
  const [storeName, setStoreName] = useState('');
  const [tagline, setTagline] = useState('');
  const [bio, setBio] = useState('');
  const [story, setStory] = useState('');
  const [craftSpecialty, setCraftSpecialty] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [instagram, setInstagram] = useState('');
  const [youtube, setYoutube] = useState('');
  const [pinterest, setPinterest] = useState('');
  const [website, setWebsite] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [copiedReferral, setCopiedReferral] = useState(false);

  useEffect(() => {
    if (!myCreatorProfile) return;
    setStoreName(myCreatorProfile.storeName || '');
    setTagline(myCreatorProfile.tagline || '');
    setBio(myCreatorProfile.bio || '');
    setStory(myCreatorProfile.story || '');
    setCraftSpecialty(myCreatorProfile.craftSpecialty || '');
    setCity(myCreatorProfile.city || '');
    setStateName(myCreatorProfile.state || '');
    setLogoUrl(myCreatorProfile.logoUrl || '');
    setBannerUrl(myCreatorProfile.bannerUrl || '');
    setInstagram(myCreatorProfile.socialLinks?.instagram || '');
    setYoutube(myCreatorProfile.socialLinks?.youtube || '');
    setPinterest(myCreatorProfile.socialLinks?.pinterest || '');
    setWebsite(myCreatorProfile.socialLinks?.website || '');
  }, [myCreatorProfile]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !myCreatorProfile) {
      setKyc(null);
      return;
    }
    let active = true;
    getDoc(doc(db, 'creatorKyc', user.uid))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setKyc({ id: snap.id, ...(snap.data() as Omit<CreatorKyc, 'id'>) });
        } else {
          setKyc(null);
        }
      })
      .catch(() => {
        if (active) setKyc(null);
      });
    return () => {
      active = false;
    };
  }, [authReady, user, myCreatorProfile]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !myCreatorProfile) {
      setCustomRequests([]);
      return;
    }
    const reqQuery = query(
      collection(db, 'customOrderRequests'),
      where('creatorId', '==', user.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      reqQuery,
      (snapshot) => {
        const list: CustomOrderRequest[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<CustomOrderRequest, 'id'>),
        }));
        list.sort((a, b) => {
          const aSec = (a.createdAt as { seconds?: number })?.seconds || 0;
          const bSec = (b.createdAt as { seconds?: number })?.seconds || 0;
          return bSec - aSec;
        });
        setCustomRequests(list);
      },
      (err) => {
        console.warn('Custom order requests listener skipped:', err.message);
      }
    );
    return () => unsub();
  }, [authReady, user, myCreatorProfile]);

  const myProducts = useMemo(() => {
    if (!user) return [];
    return allProducts.filter((p) => !p.isLocalSeed && p.creatorId === user.uid);
  }, [allProducts, user]);

  const effectiveCommissionPct =
    typeof myCreatorProfile?.commissionRate === 'number'
      ? myCreatorProfile.commissionRate
      : marketplaceSettings.defaultCommissionPercent;

  const approvedCount = myProducts.filter(
    (p) => !p.approvalStatus || p.approvalStatus === 'approved'
  ).length;
  const pendingCount = myProducts.filter((p) => p.approvalStatus === 'pending').length;
  const openRequestsCount = customRequests.filter((r) => r.status === 'new').length;

  const openAddProductModal = () => {
    setEditingProduct(null);
    setAiResult(null);
    setAiMaterials('');
    setAiCostINR('');
    setAiHoursSpent('');
    setForm({
      ...EMPTY_PRODUCT_FORM,
      artisanOrigin: myCreatorProfile
        ? `${myCreatorProfile.storeName} · ${myCreatorProfile.city}, ${myCreatorProfile.state}`
        : '',
    });
    setProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setEditingProduct(product);
    setAiResult(null);
    const extras = (product.galleryImages || []).filter((u) => u !== product.imageUrl);
    setForm({
      title: product.title,
      subtitle: product.subtitle,
      category: product.category,
      price: product.price,
      originalPrice:
        typeof product.originalPrice === 'number' && product.originalPrice > product.price
          ? String(product.originalPrice)
          : '',
      stock: product.stock,
      description: product.description,
      dimensions: product.dimensions,
      care: product.care,
      imageUrl: product.imageUrl,
      galleryInput: extras.join('\n'),
      videoUrl: product.videoUrl || '',
      artisanOrigin: product.artisanOrigin,
      madeToOrder: Boolean(product.madeToOrder),
      leadTimeDays: typeof product.leadTimeDays === 'number' ? product.leadTimeDays : 5,
      countryOfOrigin: product.countryOfOrigin || 'India',
      hsnCode: product.hsnCode || '',
    });
    setProductModalOpen(true);
  };

  const handleGenerateAiCopy = async () => {
    if (!user) return;
    if (form.title.trim().length < 2) {
      showToast('Enter a product title first before generating copy.', 'info');
      return;
    }
    setAiLoading(true);
    setAiResult(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch(`${API_BASE}/api/creator-ai`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          title: form.title.trim(),
          category: form.category,
          materials: aiMaterials.trim(),
          costINR: aiCostINR ? Number(aiCostINR) : undefined,
          hoursSpent: aiHoursSpent ? Number(aiHoursSpent) : undefined,
          city: myCreatorProfile?.city || 'India',
          commissionPercent: effectiveCommissionPct,
        }),
      });
      const data = (await resp.json()) as AiSuggestionResult & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate suggestions right now.');
      }
      setAiResult(data);
      setForm((prev) => ({
        ...prev,
        subtitle: data.subtitle ? data.subtitle.slice(0, 180) : prev.subtitle,
        description: data.description ? data.description.slice(0, 2000) : prev.description,
        care: data.care ? data.care.slice(0, 500) : prev.care,
        price:
          typeof data.suggestedPriceINR === 'number' && data.suggestedPriceINR > 0
            ? Math.round(data.suggestedPriceINR)
            : prev.price,
        originalPrice:
          typeof data.suggestedMrpINR === 'number' &&
          typeof data.suggestedPriceINR === 'number' &&
          data.suggestedMrpINR > data.suggestedPriceINR
            ? String(Math.round(data.suggestedMrpINR))
            : prev.originalPrice,
      }));
      showToast(
        data.mode === 'gemini'
          ? 'Generated product copy & pricing with AI assistant.'
          : 'Generated structured copy & pricing estimate from your inputs.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assistant request failed.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !myCreatorProfile) return;
    if (myCreatorProfile.status !== 'approved') {
      showToast('Your store must be approved before publishing products.', 'info');
      return;
    }

    const primaryUrl = sanitizeImageUrl(form.imageUrl).slice(0, 1000);
    if (!primaryUrl) {
      showToast('Please enter a valid HTTPS image URL for your product.', 'error');
      return;
    }

    const extras = form.galleryInput
      .split(/[\n,]+/)
      .map((s) => sanitizeImageUrl(s.trim()).slice(0, 1000))
      .filter((s) => Boolean(s) && s !== primaryUrl);
    const galleryImages = [primaryUrl, ...Array.from(new Set(extras))].slice(0, 8);

    const safePrice = Math.max(1, Math.min(50000000, Math.round(Number(form.price) || 0)));
    const parsedMrp = form.originalPrice.trim() ? Math.round(Number(form.originalPrice)) : 0;
    const hasValidMrp = Number.isFinite(parsedMrp) && parsedMrp > safePrice && parsedMrp <= 50000000;

    const cleanVideo = form.videoUrl.trim();
    if (cleanVideo && !/^https?:\/\/.+/i.test(cleanVideo)) {
      showToast('Video URL must start with http:// or https://', 'error');
      return;
    }

    const cleanTitle = form.title.trim().slice(0, 140);
    const cleanSubtitle = form.subtitle.trim().slice(0, 180);
    const cleanDesc = form.description.trim().slice(0, 2000);
    const cleanDims = form.dimensions.trim().slice(0, 200);
    const cleanCare = form.care.trim().slice(0, 500);
    const cleanOrigin = (
      form.artisanOrigin.trim() || `${myCreatorProfile.storeName} · ${myCreatorProfile.city}`
    ).slice(0, 120);
    const cleanCountry = (form.countryOfOrigin.trim() || 'India').slice(0, 80);
    const cleanHsn = form.hsnCode.trim().slice(0, 16);
    const safeLead = Math.max(1, Math.min(90, Math.round(Number(form.leadTimeDays) || 5)));

    if (cleanTitle.length < 2 || cleanDesc.length < 10 || cleanDims.length < 2 || cleanCare.length < 2) {
      showToast('Please complete title, description (10+ chars), dimensions, and care.', 'error');
      return;
    }

    setSavingProduct(true);
    try {
      if (editingProduct) {
        const updatePayload: Record<string, unknown> = {
          title: cleanTitle,
          subtitle: cleanSubtitle,
          category: form.category,
          price: safePrice,
          originalPrice: hasValidMrp ? parsedMrp : deleteField(),
          stock: Math.max(0, Math.min(100000, Math.round(Number(form.stock) || 0))),
          description: cleanDesc,
          dimensions: cleanDims,
          care: cleanCare,
          imageUrl: primaryUrl,
          galleryImages,
          artisanOrigin: cleanOrigin,
          approvalStatus: editingProduct.approvalStatus || 'pending',
          madeToOrder: form.madeToOrder,
          leadTimeDays: form.madeToOrder ? safeLead : deleteField(),
          videoUrl: cleanVideo ? cleanVideo.slice(0, 1000) : '',
          countryOfOrigin: cleanCountry,
          hsnCode: cleanHsn,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'products', editingProduct.id), updatePayload);
        showToast(`Updated "${cleanTitle}".`, 'success');
      } else {
        const baseSlug = slugifyProductId(`${myCreatorProfile.storeSlug}-${cleanTitle}`).slice(0, 96);
        const docId = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
        const createPayload: Record<string, unknown> = {
          title: cleanTitle,
          subtitle: cleanSubtitle,
          category: form.category,
          price: safePrice,
          stock: Math.max(0, Math.min(100000, Math.round(Number(form.stock) || 0))),
          description: cleanDesc,
          dimensions: cleanDims,
          care: cleanCare,
          imageUrl: primaryUrl,
          galleryImages,
          artisanOrigin: cleanOrigin,
          featured: false,
          creatorId: user.uid,
          creatorStoreSlug: myCreatorProfile.storeSlug,
          creatorStoreName: myCreatorProfile.storeName.slice(0, 100),
          approvalStatus: 'pending',
          madeToOrder: form.madeToOrder,
          videoUrl: cleanVideo ? cleanVideo.slice(0, 1000) : '',
          countryOfOrigin: cleanCountry,
          hsnCode: cleanHsn,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (hasValidMrp) createPayload.originalPrice = parsedMrp;
        if (form.madeToOrder) createPayload.leadTimeDays = safeLead;

        await setDoc(doc(db, 'products', docId), createPayload);
        showToast(`Submitted "${cleanTitle}" for Vrindart quality approval.`, 'success');
      }
      setProductModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editingProduct ? OperationType.UPDATE : OperationType.CREATE,
        editingProduct ? `products/${editingProduct.id}` : 'products'
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'products', deleteTarget.id));
      showToast(`Deleted "${deleteTarget.title}".`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${deleteTarget.id}`);
    }
  };

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest) return;
    setSavingReply(true);
    try {
      const numericQuote = quotedPrice.trim() ? Math.round(Number(quotedPrice)) : 0;
      const payload: Record<string, unknown> = {
        status: replyStatus,
        creatorReply: creatorReply.trim().slice(0, 1000),
        updatedAt: serverTimestamp(),
      };
      if (numericQuote >= 1 && numericQuote <= 5000000) {
        payload.quotedPriceINR = numericQuote;
      }
      await updateDoc(doc(db, 'customOrderRequests', activeRequest.id), payload);
      showToast(`Updated request "${activeRequest.title}".`, 'success');
      setActiveRequest(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customOrderRequests/${activeRequest.id}`);
    } finally {
      setSavingReply(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !myCreatorProfile) return;
    const cleanLogo = logoUrl.trim();
    const cleanBanner = bannerUrl.trim();
    if (cleanLogo && !/^https?:\/\/.+/i.test(cleanLogo)) {
      showToast('Logo URL must start with http:// or https://', 'error');
      return;
    }
    if (cleanBanner && !/^https?:\/\/.+/i.test(cleanBanner)) {
      showToast('Banner URL must start with http:// or https://', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      await updateDoc(doc(db, 'creators', user.uid), {
        storeName: storeName.trim().slice(0, 80),
        tagline: tagline.trim().slice(0, 140),
        bio: bio.trim().slice(0, 1200),
        story: story.trim().slice(0, 2000),
        craftSpecialty: craftSpecialty.trim().slice(0, 80),
        city: city.trim().slice(0, 80),
        state: stateName.trim().slice(0, 80),
        logoUrl: cleanLogo,
        bannerUrl: cleanBanner,
        socialLinks: {
          instagram: instagram.trim().slice(0, 200),
          youtube: youtube.trim().slice(0, 200),
          pinterest: pinterest.trim().slice(0, 200),
          website: website.trim().slice(0, 200),
        },
        updatedAt: serverTimestamp(),
      });
      showToast('Store profile saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `creators/${user.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDownloadCatalogCsv = () => {
    const header = [
      'Product ID',
      'Title',
      'Category',
      'Selling Price (INR)',
      'MRP (INR)',
      'Estimated Net After Commission (INR)',
      'Stock',
      'Approval Status',
      'Made to Order',
      'HSN Code',
      'Country of Origin',
    ];
    const rows = myProducts.map((p) => {
      const estNet = Math.round(p.price * (1 - effectiveCommissionPct / 100));
      return [
        p.id,
        p.title,
        p.category,
        p.price,
        p.originalPrice ?? '',
        estNet,
        p.stock,
        p.approvalStatus || 'approved',
        p.madeToOrder ? 'Yes' : 'No',
        p.hsnCode || '',
        p.countryOfOrigin || 'India',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [header.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vrindart-creator-catalog-${myCreatorProfile?.storeSlug || 'store'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded catalog & net-earning estimate CSV.', 'success');
  };

  const handleCopyReferral = () => {
    if (!myCreatorProfile) return;
    const url = `https://vrindart.in/sell?ref=${encodeURIComponent(myCreatorProfile.referralCode)}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopiedReferral(true);
        showToast('Referral link copied to clipboard.', 'success');
        window.setTimeout(() => setCopiedReferral(false), 2500);
      })
      .catch(() => {
        showToast(`Referral code: ${myCreatorProfile.referralCode}`, 'info');
      });
  };

  if (!authReady) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-16">
        <div className="h-64 skeleton-shimmer border border-black/8" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-4 py-20">
        <div className="bg-white border border-black/10 p-8 text-center space-y-5">
          <Store className="w-8 h-8 text-[#C5A059] mx-auto" />
          <h1 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Creator Studio Dashboard
          </h1>
          <p className="text-sm text-[#5C574F] leading-relaxed">
            Sign in to manage your Vrindart creator store, upload handmade editions, use the AI
            copy &amp; pricing assistant, and respond to custom order requests.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30]"
            >
              Continue with Google
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'sell' })}
              className="px-6 py-3 border border-black/15 text-sm font-medium text-[#1C1A17] hover:bg-[#F2ECE1]"
            >
              Apply to Sell
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!myCreatorProfile) {
    return (
      <main className="max-w-xl mx-auto px-4 py-20">
        <div className="bg-white border border-black/10 p-8 text-center space-y-5">
          <Store className="w-8 h-8 text-[#C5A059] mx-auto" />
          <h1 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Open Your Free Creator Store
          </h1>
          <p className="text-sm text-[#5C574F] leading-relaxed">
            We couldn&apos;t find a creator store linked to <strong>{user.email}</strong> yet.
            Joining is free (₹{marketplaceSettings.joiningFeeINR} joining fee, ₹
            {marketplaceSettings.listingFeeINR} listing fee) with {effectiveCommissionPct}%
            commission only on successful sales.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'sell' })}
            className="inline-flex items-center gap-2 px-7 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30]"
          >
            <span>Start Creator Registration</span>
            <ArrowUpRight className="w-4 h-4 text-[#C5A059]" />
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-10 lg:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 bg-[#0D261F] text-[#FAF7F2] p-6 space-y-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#C5A059]">Creator Studio</p>
            <h1 className="font-serif text-2xl font-medium mt-1 break-words">
              {myCreatorProfile.storeName}
            </h1>
            <p className="text-xs text-[#D5CFC4] mt-1">
              /creator/{myCreatorProfile.storeSlug}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
              <span
                className={`px-2 py-0.5 uppercase tracking-wider font-semibold ${
                  myCreatorProfile.status === 'approved'
                    ? 'bg-[#C5A059] text-[#0D261F]'
                    : myCreatorProfile.status === 'suspended'
                    ? 'bg-[#8C2F2F] text-white'
                    : 'bg-white/15 text-[#FDE68A]'
                }`}
              >
                {myCreatorProfile.status}
              </span>
              {myCreatorProfile.isHandmadeVerified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white/12 text-[#FAF7F2]">
                  <BadgeCheck className="w-3 h-3 text-[#C5A059]" />
                  <span>Handmade</span>
                </span>
              )}
            </div>
          </div>

          <nav className="space-y-1.5">
            <button
              type="button"
              onClick={() => setTab('products')}
              className={`w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'products'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <span className="flex items-center gap-3">
                <Package className="w-4 h-4" />
                <span>My Products</span>
              </span>
              <span className="text-xs tabular-nums">{myProducts.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'requests'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <span className="flex items-center gap-3">
                <MessageSquare className="w-4 h-4" />
                <span>Custom Requests</span>
              </span>
              <span className="text-xs tabular-nums">{openRequestsCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'profile'
                  ? 'bg-[#C5A059] text-[#0D261F]'
                  : 'text-[#D5CFC4] hover:bg-white/8'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>Store Profile &amp; Tools</span>
            </button>
          </nav>

          {myCreatorProfile.status === 'approved' && (
            <button
              type="button"
              onClick={() => navigate({ page: 'creator', slug: myCreatorProfile.storeSlug })}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#C5A059]/60 text-xs font-medium text-[#FDE68A] hover:bg-white/8 transition-colors"
            >
              <span>View Public Storefront</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </aside>

        {/* Main Panel */}
        <section className="lg:col-span-9 space-y-6">
          {/* Status Banner */}
          {myCreatorProfile.status === 'pending' && (
            <div className="bg-[#FDF8EC] border border-[#C5A059]/50 p-5 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#8E6F36] shrink-0 mt-0.5" />
              <div className="text-sm text-[#47423B] space-y-1">
                <p className="font-semibold text-[#1C1A17]">
                  Application Under Admin Verification
                </p>
                <p>
                  Your storefront and private KYC submission are under review. You can polish your
                  store bio, story, and social links now; product publishing unlocks automatically
                  once approved.
                </p>
              </div>
            </div>
          )}

          {myCreatorProfile.status === 'suspended' && (
            <div className="bg-[#FDF2F2] border border-[#8C2F2F]/40 p-5 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#8C2F2F] shrink-0 mt-0.5" />
              <div className="text-sm text-[#47423B] space-y-1">
                <p className="font-semibold text-[#8C2F2F]">Store Temporarily Suspended</p>
                <p>
                  {myCreatorProfile.suspensionReason ||
                    'Please contact support@vrindart.in or raise a ticket on the Legal & Grievance page for review.'}
                </p>
              </div>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-black/8 p-4">
              <p className="text-xs text-[#6B655C]">Live Listings</p>
              <p className="font-serif text-2xl font-semibold text-[#0D261F] mt-1 tabular-nums">
                {approvedCount}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-4">
              <p className="text-xs text-[#6B655C]">Pending Review</p>
              <p className="font-serif text-2xl font-semibold text-[#8E6F36] mt-1 tabular-nums">
                {pendingCount}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-4">
              <p className="text-xs text-[#6B655C]">Store Followers</p>
              <p className="font-serif text-2xl font-semibold text-[#1C1A17] mt-1 tabular-nums">
                {myCreatorProfile.followersCount}
              </p>
            </div>
            <div className="bg-white border border-black/8 p-4">
              <p className="text-xs text-[#6B655C]">Your Commission</p>
              <p className="font-serif text-2xl font-semibold text-[#1C1A17] mt-1 tabular-nums">
                {effectiveCommissionPct}%
              </p>
            </div>
          </div>

          {tab === 'products' && (
            <div className="bg-white border border-black/8">
              <div className="px-6 py-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-xl font-medium text-[#1C1A17]">My Products</h2>
                  <p className="text-xs text-[#6B655C] mt-0.5">
                    ₹0 listing fee · New submissions are reviewed by Vrindart before going live
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadCatalogCsv}
                    disabled={myProducts.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-black/15 text-xs font-medium text-[#1C1A17] hover:bg-[#F2ECE1] disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5 text-[#8E6F36]" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    disabled={myCreatorProfile.status !== 'approved'}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>Add Product</span>
                  </button>
                </div>
              </div>

              {myProducts.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-3">
                  <p className="font-serif text-xl text-[#1C1A17]">No products listed yet</p>
                  <p className="text-sm text-[#6B655C] max-w-md mx-auto">
                    {myCreatorProfile.status === 'approved'
                      ? 'Add your first handmade edition using our built-in AI description and pricing assistant.'
                      : 'Once your creator store is approved, you can list unlimited handmade products for free.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/8 bg-[#FAF7F2] text-xs text-[#6B655C]">
                        <th className="py-3 px-5 font-medium">Piece</th>
                        <th className="py-3 px-4 font-medium">Price / Est. Net</th>
                        <th className="py-3 px-4 font-medium">Stock</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6 text-sm">
                      {myProducts.map((p) => {
                        const estNet = Math.round(p.price * (1 - effectiveCommissionPct / 100));
                        const status = p.approvalStatus || 'approved';
                        return (
                          <tr key={p.id} className="hover:bg-[#FAF7F2]/60">
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-3 min-w-[200px]">
                                <img
                                  src={p.imageUrl}
                                  alt={p.title}
                                  referrerPolicy="no-referrer"
                                  className="w-11 h-11 object-cover bg-[#F2ECE1] shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-medium text-[#1C1A17] truncate">{p.title}</p>
                                  <p className="text-xs text-[#6B655C] truncate">
                                    {p.category}
                                    {p.madeToOrder ? ` · Made to Order (${p.leadTimeDays || 5}d)` : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 tabular-nums">
                              <span className="font-semibold text-[#1C1A17] block">
                                {formatINR(p.price)}
                              </span>
                              <span className="text-[11px] text-[#0D261F]">
                                Net ~{formatINR(estNet)}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 tabular-nums text-[#1C1A17]">{p.stock}</td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 text-[11px] uppercase tracking-wider font-semibold ${
                                  status === 'approved'
                                    ? 'bg-[#E6F2EC] text-[#0D261F]'
                                    : status === 'rejected'
                                    ? 'bg-[#FDF2F2] text-[#8C2F2F]'
                                    : 'bg-[#FDF8EC] text-[#8E6F36]'
                                }`}
                              >
                                {status}
                              </span>
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditProductModal(p)}
                                  aria-label={`Edit ${p.title}`}
                                  className="p-2 border border-black/12 text-[#47423B] hover:border-[#0D261F] hover:text-[#0D261F]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(p)}
                                  aria-label={`Delete ${p.title}`}
                                  className="p-2 border border-black/12 text-[#787269] hover:border-[#8C2F2F] hover:text-[#8C2F2F]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Honest Roadmap Notice for Multi-Seller Sub-Orders & Payouts */}
              <div className="px-6 py-4 bg-[#FAF7F2] border-t border-black/8 flex items-start gap-3 text-xs text-[#5C574F]">
                <ShieldCheck className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong className="text-[#1C1A17]">Payouts &amp; Split Orders Roadmap:</strong>{' '}
                  To protect customer privacy in multi-seller baskets, direct seller access to buyer
                  order lists is intentionally locked. Automated per-creator sub-orders,{' '}
                  <strong>Razorpay Route</strong> split settlements, and{' '}
                  <strong>Shiprocket / Delhivery</strong> label generation activate in Phase 6–7
                  once live marketplace API accounts are approved and configured.
                </p>
              </div>
            </div>
          )}

          {tab === 'requests' && (
            <div className="bg-white border border-black/8">
              <div className="px-6 py-5 border-b border-black/8">
                <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                  Custom &amp; Made-to-Order Requests
                </h2>
                <p className="text-xs text-[#6B655C] mt-0.5">
                  Buyers who visit your personal storefront can request bespoke colors, sizes, or
                  bulk festive pieces.
                </p>
              </div>

              {customRequests.length === 0 ? (
                <div className="py-16 px-6 text-center text-sm text-[#6B655C]">
                  No custom requests received yet. Share your personal link{' '}
                  <strong className="text-[#0D261F]">
                    vrindart.in/creator/{myCreatorProfile.storeSlug}
                  </strong>{' '}
                  to invite commissions.
                </div>
              ) : (
                <div className="divide-y divide-black/8">
                  {customRequests.map((req) => (
                    <div key={req.id} className="p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`px-2 py-0.5 uppercase tracking-wider font-semibold ${
                              req.status === 'new'
                                ? 'bg-[#FDF8EC] text-[#8E6F36]'
                                : req.status === 'accepted'
                                ? 'bg-[#E6F2EC] text-[#0D261F]'
                                : req.status === 'quoted'
                                ? 'bg-[#EBF2F7] text-[#1C4A6E]'
                                : 'bg-[#F2ECE1] text-[#6B655C]'
                            }`}
                          >
                            {req.status}
                          </span>
                          <span className="text-[#6B655C]">{formatTimestamp(req.createdAt)}</span>
                          <span className="text-[#6B655C] tabular-nums">Qty: {req.quantity}</span>
                          {typeof req.budgetINR === 'number' && (
                            <span className="text-[#1C1A17] font-medium tabular-nums">
                              Budget: {formatINR(req.budgetINR)}
                            </span>
                          )}
                        </div>
                        <h3 className="font-serif text-lg text-[#1C1A17]">{req.title}</h3>
                        <p className="text-sm text-[#47423B] leading-relaxed">{req.details}</p>
                        <p className="text-xs text-[#6B655C]">
                          Buyer: {req.buyerName} ({req.buyerEmail})
                        </p>
                        {(req.quotedPriceINR || req.creatorReply) && (
                          <div className="mt-2 p-3 bg-[#FAF7F2] border border-black/8 text-xs space-y-1">
                            {typeof req.quotedPriceINR === 'number' && (
                              <p className="font-semibold text-[#0D261F] tabular-nums">
                                Your Quote: {formatINR(req.quotedPriceINR)}
                              </p>
                            )}
                            {req.creatorReply && <p className="text-[#47423B]">{req.creatorReply}</p>}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRequest(req);
                          setReplyStatus(
                            req.status === 'accepted' || req.status === 'declined'
                              ? req.status
                              : 'quoted'
                          );
                          setQuotedPrice(req.quotedPriceINR ? String(req.quotedPriceINR) : '');
                          setCreatorReply(req.creatorReply || '');
                        }}
                        className="px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] shrink-0 self-start"
                      >
                        Respond / Quote
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              {/* Referral Card */}
              <div className="bg-[#FAF7F2] border border-[#C5A059]/45 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#8E6F36]">
                    Creator Referral Programme
                  </p>
                  <p className="text-sm text-[#1C1A17]">
                    Invite fellow small creators using code{' '}
                    <strong className="font-mono text-[#0D261F]">
                      {myCreatorProfile.referralCode}
                    </strong>
                    .
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyReferral}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] shrink-0"
                >
                  {copiedReferral ? (
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#C5A059]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#C5A059]" />
                  )}
                  <span>{copiedReferral ? 'Link Copied' : 'Copy Referral Link'}</span>
                </button>
              </div>

              {/* Public Store Profile Form */}
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-black/8 p-6 sm:p-8 space-y-5"
              >
                <div className="border-b border-black/8 pb-4">
                  <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                    Public Storefront Details
                  </h2>
                  <p className="text-xs text-[#6B655C] mt-0.5">
                    Store URL slug (<span className="font-mono">/creator/{myCreatorProfile.storeSlug}</span>) is locked to preserve links &amp; SEO.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Store Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Craft Specialty
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={craftSpecialty}
                      onChange={(e) => setCraftSpecialty(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#47423B] mb-1">Tagline</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#47423B] mb-1">
                    Short Bio (visible on cards &amp; storefront)
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    maxLength={1200}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#47423B] mb-1">
                    Creator Story (optional)
                  </label>
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={story}
                    onChange={(e) => setStory(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">City</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">State</label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Store Logo URL (HTTPS)
                    </label>
                    <input
                      type="url"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Store Banner URL (HTTPS)
                    </label>
                    <input
                      type="url"
                      value={bannerUrl}
                      onChange={(e) => setBannerUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Instagram URL
                    </label>
                    <input
                      type="url"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      YouTube URL
                    </label>
                    <input
                      type="url"
                      value={youtube}
                      onChange={(e) => setYoutube(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Pinterest URL
                    </label>
                    <input
                      type="url"
                      value={pinterest}
                      onChange={(e) => setPinterest(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Website URL
                    </label>
                    <input
                      type="url"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:opacity-40"
                  >
                    {savingProfile ? 'Saving...' : 'Save Store Profile'}
                  </button>
                </div>
              </form>

              {/* Private KYC Summary Card */}
              <div className="bg-white border border-black/8 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/8">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                    <h3 className="font-serif text-lg font-medium text-[#1C1A17]">
                      Private KYC &amp; Settlement Vault
                    </h3>
                  </div>
                  {kyc && (
                    <span
                      className={`px-2 py-0.5 text-[11px] uppercase tracking-wider font-semibold ${
                        kyc.kycStatus === 'verified'
                          ? 'bg-[#E6F2EC] text-[#0D261F]'
                          : kyc.kycStatus === 'rejected'
                          ? 'bg-[#FDF2F2] text-[#8C2F2F]'
                          : 'bg-[#FDF8EC] text-[#8E6F36]'
                      }`}
                    >
                      KYC: {kyc.kycStatus}
                    </span>
                  )}
                </div>
                {kyc ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-[#6B655C] block">Legal Name</span>
                      <span className="font-medium text-[#1C1A17]">{kyc.legalName}</span>
                    </div>
                    <div>
                      <span className="text-[#6B655C] block">PAN</span>
                      <span className="font-mono text-[#1C1A17]">
                        •••••{kyc.panNumber.slice(-5)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#6B655C] block">GST / Enrolment</span>
                      <span className="font-mono text-[#1C1A17]">{kyc.gstinOrEnrolmentId}</span>
                    </div>
                    <div>
                      <span className="text-[#6B655C] block">Bank Account</span>
                      <span className="font-medium text-[#1C1A17]">
                        {kyc.bankName} · ••••{kyc.bankAccountLast4}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#6B655C] block">IFSC</span>
                      <span className="font-mono text-[#1C1A17]">{kyc.bankIfsc}</span>
                    </div>
                    <div>
                      <span className="text-[#6B655C] block">UPI ID</span>
                      <span className="text-[#1C1A17]">{kyc.upiId || '—'}</span>
                    </div>
                    {kyc.adminNote && (
                      <div className="sm:col-span-3 p-3 bg-[#FAF7F2] border border-black/8">
                        <span className="text-[#6B655C] block mb-0.5">Reviewer Note</span>
                        <span className="text-[#1C1A17]">{kyc.adminNote}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#6B655C]">
                    No private KYC record loaded yet. Complete it via{' '}
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'sell' })}
                      className="underline text-[#0D261F]"
                    >
                      Creator Registration
                    </button>
                    .
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setProductModalOpen(false)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <form
            onSubmit={handleSaveProduct}
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF7F2] border border-black/12 p-6 sm:p-8 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/10">
              <h3 className="font-serif text-2xl font-medium text-[#1C1A17]">
                {editingProduct ? 'Edit Product' : 'Add Handmade Product'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-[#5C574F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Product Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Hand-Painted Brass Diya"
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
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
            </div>

            {/* AI Copy & Pricing Assistant Box */}
            <div className="bg-white border border-[#C5A059]/45 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C5A059]" />
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D261F]">
                    AI Description, SEO &amp; Pricing Assistant
                  </p>
                </div>
                <span className="text-[11px] text-[#6B655C]">
                  Factors in {effectiveCommissionPct}% fee
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={aiMaterials}
                  onChange={(e) => setAiMaterials(e.target.value)}
                  placeholder="Materials (e.g. clay, brass)"
                  className="px-3 py-1.5 bg-[#FAF7F2] border border-black/12 text-xs focus:outline-none focus:border-[#0D261F]"
                />
                <input
                  type="number"
                  min={0}
                  value={aiCostINR}
                  onChange={(e) => setAiCostINR(e.target.value)}
                  placeholder="Material + Pack Cost (₹)"
                  className="px-3 py-1.5 bg-[#FAF7F2] border border-black/12 text-xs tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={aiHoursSpent}
                  onChange={(e) => setAiHoursSpent(e.target.value)}
                  placeholder="Hours to Craft"
                  className="px-3 py-1.5 bg-[#FAF7F2] border border-black/12 text-xs tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleGenerateAiCopy}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>{aiLoading ? 'Generating...' : 'Auto-Fill Copy & Suggested Price'}</span>
                </button>
                {aiResult?.pricingNote && (
                  <p className="text-[11px] text-[#5C574F] flex-1 min-w-[200px]">
                    {aiResult.pricingNote}
                  </p>
                )}
              </div>
              {aiResult?.seoKeywords && aiResult.seoKeywords.length > 0 && (
                <p className="text-[11px] text-[#8E6F36]">
                  SEO terms: {aiResult.seoKeywords.join(' · ')}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">Subtitle</label>
              <input
                type="text"
                maxLength={180}
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">Description</label>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={2000}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Selling Price (₹)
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
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  MRP (Optional ₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.originalPrice}
                  onChange={(e) => setForm((f) => ({ ...f, originalPrice: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Stock Qty</label>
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
                  Dimensions &amp; Weight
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
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Care Instructions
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Country of Origin (Legal Metrology)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.countryOfOrigin}
                  onChange={(e) => setForm((f) => ({ ...f, countryOfOrigin: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  HSN Code (Optional)
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={form.hsnCode}
                  onChange={(e) => setForm((f) => ({ ...f, hsnCode: e.target.value }))}
                  placeholder="e.g. 6810"
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Artisan Origin Label
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.artisanOrigin}
                  onChange={(e) => setForm((f) => ({ ...f, artisanOrigin: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Primary Image URL (HTTPS)
                </label>
                <input
                  type="url"
                  required
                  value={form.imageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#47423B] mb-1">
                    Additional Gallery URLs (one per line, up to 7)
                  </label>
                  <textarea
                    rows={3}
                    value={form.galleryInput}
                    onChange={(e) => setForm((f) => ({ ...f, galleryInput: e.target.value }))}
                    placeholder="https://..."
                    className="w-full px-3 py-2 bg-white border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#47423B] mb-1">
                      Product Video URL (Optional HTTPS)
                    </label>
                    <input
                      type="url"
                      value={form.videoUrl}
                      onChange={(e) => setForm((f) => ({ ...f, videoUrl: e.target.value }))}
                      placeholder="https://youtube.com/..."
                      className="w-full px-3 py-2 bg-white border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-[#1C1A17] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.madeToOrder}
                        onChange={(e) => setForm((f) => ({ ...f, madeToOrder: e.target.checked }))}
                        className="accent-[#0D261F]"
                      />
                      <span>Made to Order</span>
                    </label>
                    {form.madeToOrder && (
                      <div className="inline-flex items-center gap-1.5 text-xs">
                        <span className="text-[#6B655C]">Lead time:</span>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={form.leadTimeDays}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, leadTimeDays: Number(e.target.value) }))
                          }
                          className="w-16 px-2 py-1 bg-white border border-black/14 tabular-nums"
                        />
                        <span className="text-[#6B655C]">days</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-black/10 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="px-5 py-2.5 border border-black/15 text-sm text-[#47423B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4 text-[#C5A059]" />
                <span>
                  {savingProduct
                    ? 'Saving...'
                    : editingProduct
                    ? 'Save Changes'
                    : 'Submit for Review'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Product Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setDeleteTarget(null)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-sm bg-[#FAF7F2] border border-black/12 p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-xl text-[#1C1A17]">Remove Product?</h3>
            <p className="text-sm text-[#5C574F]">
              Permanently remove <strong>{deleteTarget.title}</strong> from your store listings?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-black/15 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProduct}
                className="px-4 py-2 bg-[#8C2F2F] text-white text-xs font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Request Response Modal */}
      {activeRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setActiveRequest(null)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <form
            onSubmit={handleSaveReply}
            className="relative z-10 w-full max-w-md bg-[#FAF7F2] border border-black/12 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-black/10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#8E6F36]">
                  Respond to Buyer
                </p>
                <h3 className="font-serif text-xl text-[#1C1A17]">{activeRequest.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveRequest(null)}
                aria-label="Close modal"
                className="p-1 text-[#5C574F]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">Status</label>
              <select
                value={replyStatus}
                onChange={(e) =>
                  setReplyStatus(e.target.value as 'quoted' | 'accepted' | 'declined')
                }
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
              >
                <option value="quoted">Send Quote</option>
                <option value="accepted">Accept Request</option>
                <option value="declined">Decline Request</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Quoted Total Price (INR ₹, optional)
              </label>
              <input
                type="number"
                min={1}
                value={quotedPrice}
                onChange={(e) => setQuotedPrice(e.target.value)}
                placeholder="e.g. 2400"
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Message &amp; Estimated Dispatch Time
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={creatorReply}
                onChange={(e) => setCreatorReply(e.target.value)}
                placeholder="Share crafting timeline, custom options, or packaging details..."
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveRequest(null)}
                className="px-4 py-2 border border-black/15 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingReply}
                className="px-5 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium disabled:opacity-40"
              >
                {savingReply ? 'Sending...' : 'Save Response'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
