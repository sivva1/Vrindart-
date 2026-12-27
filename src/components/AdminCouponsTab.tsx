import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, formatTimestamp } from '../lib/format';
import type {
  CouponDiscountType,
  CouponKind,
  CouponLockRecord,
  CouponRecord,
} from '../types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateSecureToken(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function getExpiryMs(raw: unknown): number | null {
  if (!raw) return null;
  if (typeof raw === 'object' && raw !== null && 'toMillis' in raw && typeof (raw as { toMillis: () => number }).toMillis === 'function') {
    return (raw as { toMillis: () => number }).toMillis();
  }
  if (raw instanceof Date) return raw.getTime();
  return null;
}

function getCouponKindLabel(kind: CouponKind): string {
  if (kind === 'first_customer_free') return 'First Customer Free';
  if (kind === 'creator_free') return 'Creator Advertising';
  return 'Promo Discount';
}

function getCouponOfferText(coupon: CouponRecord): string {
  if (coupon.discountType === 'free_all') return '100% Free + ₹0 Delivery';
  if (coupon.discountType === 'percent') {
    return `${coupon.discountValue}% Off${coupon.freeShipping ? ' + Free Delivery' : ''}`;
  }
  return `${formatINR(coupon.discountValue)} Off${coupon.freeShipping ? ' + Free Delivery' : ''}`;
}

export function AdminCouponsTab() {
  const { user, showToast } = useStore();

  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [locks, setLocks] = useState<CouponLockRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CouponRecord | null>(null);

  // Create form state
  const [label, setLabel] = useState('First Customer Free Order');
  const [kind, setKind] = useState<CouponKind>('first_customer_free');
  const [discountType, setDiscountType] = useState<CouponDiscountType>('free_all');
  const [discountValue, setDiscountValue] = useState<number>(100);
  const [freeShipping, setFreeShipping] = useState(true);
  const [customCode, setCustomCode] = useState('');
  const [maxUses, setMaxUses] = useState<number>(1);
  const [batchCount, setBatchCount] = useState<number>(1);
  const [minSubtotalINR, setMinSubtotalINR] = useState<number>(0);
  const [expiryDate, setExpiryDate] = useState('');
  const [allowedEmailsInput, setAllowedEmailsInput] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const couponsQ = query(
      collection(db, 'coupons'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const locksQ = query(
      collection(db, 'couponLocks'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );

    const unsubCoupons = onSnapshot(
      couponsQ,
      (snap) => {
        setCoupons(
          snap.docs.map((d) => ({
            ...(d.data() as CouponRecord),
            code: d.id,
          }))
        );
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'coupons');
      }
    );

    const unsubLocks = onSnapshot(
      locksQ,
      (snap) => {
        setLocks(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CouponLockRecord, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'couponLocks');
      }
    );

    return () => {
      unsubCoupons();
      unsubLocks();
    };
  }, []);

  const stats = useMemo(() => {
    const activeCount = coupons.filter((c) => c.active && c.usedCount < c.maxUses).length;
    const totalRedemptions = coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);
    const singleUseAvailable = coupons.filter(
      (c) => c.maxUses === 1 && c.active && c.usedCount === 0
    ).length;
    return { activeCount, totalRedemptions, singleUseAvailable };
  }, [coupons]);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      showToast(`Copied ${code}`, 'success');
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    } catch {
      showToast(`Code: ${code}`, 'info');
    }
  };

  const applyPreset = (preset: 'first' | 'creator' | 'single_promo') => {
    if (preset === 'first') {
      setLabel('First Customer Free Order');
      setKind('first_customer_free');
      setDiscountType('free_all');
      setDiscountValue(100);
      setFreeShipping(true);
      setMaxUses(1);
      setBatchCount(1);
      setMinSubtotalINR(0);
      setNote('Strictly 1 use globally across all users. Covers item + delivery.');
    } else if (preset === 'creator') {
      setLabel('Creator Advertising Free Order');
      setKind('creator_free');
      setDiscountType('free_all');
      setDiscountValue(100);
      setFreeShipping(true);
      setMaxUses(10);
      setBatchCount(1);
      setMinSubtotalINR(0);
      setNote('Common code for creators promoting Vrindart. 1 use per account.');
    } else {
      setLabel('Festival 15% Off');
      setKind('promo_discount');
      setDiscountType('percent');
      setDiscountValue(15);
      setFreeShipping(false);
      setMaxUses(1);
      setBatchCount(5);
      setMinSubtotalINR(0);
      setNote('Unique single-use promo codes.');
    }
  };

  const handleCreateStarterCoupons = async () => {
    if (!user?.email) return;
    setSubmitting(true);
    try {
      const firstCode = `VRD-FIRST-${generateSecureToken(4)}-${generateSecureToken(4)}`;
      const creatorCode = `VRD-CRTR-${generateSecureToken(4)}`;
      const batch = writeBatch(db);

      batch.set(doc(db, 'coupons', firstCode), {
        code: firstCode,
        label: 'First Customer Free Order',
        kind: 'first_customer_free',
        discountType: 'free_all',
        discountValue: 100,
        freeShipping: true,
        minSubtotalINR: 0,
        maxUses: 1,
        usedCount: 0,
        active: true,
        allowedEmails: [],
        expiresAt: null,
        note: 'Strictly single-use globally. 100% off product + ₹0 delivery.',
        createdByEmail: user.email.slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'coupons', creatorCode), {
        code: creatorCode,
        label: 'Creator Advertising Free Order',
        kind: 'creator_free',
        discountType: 'free_all',
        discountValue: 100,
        freeShipping: true,
        minSubtotalINR: 0,
        maxUses: 10,
        usedCount: 0,
        active: true,
        allowedEmails: [],
        expiresAt: null,
        note: 'Common creator code — 1 free order per creator account (up to 10 creators).',
        createdByEmail: user.email.slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      showToast(`Created ${firstCode} & ${creatorCode}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'coupons');
      showToast('Failed to create starter coupons.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCustomCoupons = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;

    const cleanLabel = label.trim().slice(0, 100);
    if (cleanLabel.length < 2) {
      showToast('Enter a clear coupon label.', 'error');
      return;
    }

    const safeMaxUses = Math.max(1, Math.min(10000, Math.round(Number(maxUses) || 1)));
    const safeMinSubtotal = Math.max(0, Math.min(1000000, Math.round(Number(minSubtotalINR) || 0)));
    const safeBatch = customCode.trim()
      ? 1
      : Math.max(1, Math.min(20, Math.round(Number(batchCount) || 1)));

    const effectiveDiscountValue =
      discountType === 'free_all'
        ? 100
        : discountType === 'percent'
        ? Math.max(1, Math.min(100, Math.round(Number(discountValue) || 1)))
        : Math.max(1, Math.min(1000000, Math.round(Number(discountValue) || 1)));

    const effectiveFreeShipping = discountType === 'free_all' ? true : freeShipping;

    const parsedEmails = allowedEmailsInput
      .split(/[\s,;]+/)
      .map((em) => em.trim().toLowerCase())
      .filter((em) => em.length >= 3 && em.includes('@'))
      .slice(0, 50);

    let parsedExpiry: Timestamp | null = null;
    if (expiryDate.trim()) {
      const endOfDay = new Date(`${expiryDate.trim()}T23:59:59+05:30`);
      if (!Number.isNaN(endOfDay.getTime())) {
        parsedExpiry = Timestamp.fromDate(endOfDay);
      }
    }

    const prefix =
      kind === 'first_customer_free'
        ? 'VRD-FIRST'
        : kind === 'creator_free'
        ? 'VRD-CRTR'
        : 'VRD-OFFER';

    const codesToCreate: string[] = [];
    if (customCode.trim()) {
      const normalized = customCode
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '');
      if (!/^[A-Z0-9-]{4,40}$/.test(normalized)) {
        showToast('Custom code must be 4–40 characters (A–Z, 0–9, hyphens).', 'error');
        return;
      }
      codesToCreate.push(normalized);
    } else {
      for (let i = 0; i < safeBatch; i++) {
        codesToCreate.push(
          safeBatch === 1 && kind === 'creator_free'
            ? `${prefix}-${generateSecureToken(5)}`
            : `${prefix}-${generateSecureToken(4)}-${generateSecureToken(4)}`
        );
      }
    }

    setSubmitting(true);
    try {
      const existingSet = new Set(coupons.map((c) => c.code));
      const uniqueCodes = codesToCreate.filter((code) => !existingSet.has(code));
      if (uniqueCodes.length === 0) {
        showToast('That coupon code already exists. Choose another code.', 'error');
        setSubmitting(false);
        return;
      }

      if (uniqueCodes.length === 1) {
        const code = uniqueCodes[0];
        await setDoc(doc(db, 'coupons', code), {
          code,
          label: cleanLabel,
          kind,
          discountType,
          discountValue: effectiveDiscountValue,
          freeShipping: effectiveFreeShipping,
          minSubtotalINR: safeMinSubtotal,
          maxUses: safeMaxUses,
          usedCount: 0,
          active: true,
          allowedEmails: parsedEmails,
          expiresAt: parsedExpiry,
          note: note.trim().slice(0, 240),
          createdByEmail: user.email.slice(0, 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const batch = writeBatch(db);
        for (const code of uniqueCodes) {
          batch.set(doc(db, 'coupons', code), {
            code,
            label: cleanLabel,
            kind,
            discountType,
            discountValue: effectiveDiscountValue,
            freeShipping: effectiveFreeShipping,
            minSubtotalINR: safeMinSubtotal,
            maxUses: safeMaxUses,
            usedCount: 0,
            active: true,
            allowedEmails: parsedEmails,
            expiresAt: parsedExpiry,
            note: note.trim().slice(0, 240),
            createdByEmail: user.email.slice(0, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }

      setCustomCode('');
      showToast(
        uniqueCodes.length === 1
          ? `Created secure coupon ${uniqueCodes[0]}`
          : `Generated ${uniqueCodes.length} unique coupon codes`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'coupons');
      showToast('Could not save coupon code(s).', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (coupon: CouponRecord) => {
    try {
      await updateDoc(doc(db, 'coupons', coupon.code), {
        active: !coupon.active,
        updatedAt: serverTimestamp(),
      });
      showToast(
        `${coupon.code} ${coupon.active ? 'paused' : 'activated'}.`,
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coupons/${coupon.code}`);
      showToast('Could not update coupon status.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const code = deleteTarget.code;
    setDeleteTarget(null);
    try {
      await deleteDoc(doc(db, 'coupons', code));
      showToast(`Deleted coupon ${code}.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coupons/${code}`);
      showToast('Could not delete coupon.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      {/* Quick Starter Setup Banner */}
      <div className="bg-[#0D261F] text-[#FAF7F2] p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-[#C5A059]">
            <ShieldCheck className="w-4 h-4" />
            <span>Race-Proof Atomic Locks</span>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-medium">
            Generate First Customer & Creator Free Coupons
          </h2>
          <p className="text-xs text-[#D5CFC4] leading-relaxed">
            No secret codes are stored in the public website code. Click once to create two
            cryptographically random coupons: a{' '}
            <strong className="text-white">strictly single-use globally</strong> First Customer Free
            code (₹0 item + ₹0 delivery) and a{' '}
            <strong className="text-white">common Creator Advertising code</strong> (1 free order per
            creator account, capped at 10 uses).
          </p>
        </div>
        <button
          type="button"
          disabled={submitting}
          onClick={handleCreateStarterCoupons}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#C5A059] text-[#0D261F] text-xs font-semibold hover:bg-[#D4B26C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          <span>{submitting ? 'Generating...' : 'Create Starter Coupons'}</span>
        </button>
      </div>

      {/* Mini Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-black/8 p-5">
          <p className="text-xs text-[#6B655C]">Active Coupons</p>
          <p className="font-serif text-2xl font-semibold text-[#1C1A17] mt-1 tabular-nums">
            {stats.activeCount}
          </p>
        </div>
        <div className="bg-white border border-black/8 p-5">
          <p className="text-xs text-[#6B655C]">Unused Single-Use Codes</p>
          <p className="font-serif text-2xl font-semibold text-[#0D261F] mt-1 tabular-nums">
            {stats.singleUseAvailable}
          </p>
        </div>
        <div className="bg-white border border-black/8 p-5">
          <p className="text-xs text-[#6B655C]">Total Locked Redemptions</p>
          <p className="font-serif text-2xl font-semibold text-[#1C1A17] mt-1 tabular-nums">
            {stats.totalRedemptions}
          </p>
        </div>
      </div>

      {/* Create Custom / Bulk Coupon Form */}
      <form
        onSubmit={handleCreateCustomCoupons}
        className="bg-white border border-black/8 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/8">
          <div>
            <h3 className="font-serif text-lg font-medium text-[#1C1A17]">
              Create Custom Coupon or Bulk Single-Use Codes
            </h3>
            <p className="text-xs text-[#6B655C] mt-0.5">
              Set Max Uses to 1 so a code works strictly once across the entire store, regardless of
              who tries to redeem it.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyPreset('first')}
              className="px-3 py-1.5 border border-black/15 text-[11px] font-medium text-[#1C1A17] hover:bg-[#FAF7F2]"
            >
              Preset: First Free
            </button>
            <button
              type="button"
              onClick={() => applyPreset('creator')}
              className="px-3 py-1.5 border border-black/15 text-[11px] font-medium text-[#1C1A17] hover:bg-[#FAF7F2]"
            >
              Preset: Creator Free
            </button>
            <button
              type="button"
              onClick={() => applyPreset('single_promo')}
              className="px-3 py-1.5 border border-black/15 text-[11px] font-medium text-[#1C1A17] hover:bg-[#FAF7F2]"
            >
              Preset: 5× 15% Off
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">Label</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">Coupon Type</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as CouponKind)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
            >
              <option value="first_customer_free">First Customer Free (checks 0 prior orders)</option>
              <option value="creator_free">Creator Advertising Free (1 use per account)</option>
              <option value="promo_discount">Promotional Discount</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Discount Rule
            </label>
            <select
              value={discountType}
              onChange={(e) => {
                const next = e.target.value as CouponDiscountType;
                setDiscountType(next);
                if (next === 'free_all') {
                  setDiscountValue(100);
                  setFreeShipping(true);
                } else if (next === 'percent' && discountValue > 100) {
                  setDiscountValue(15);
                }
              }}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
            >
              <option value="free_all">100% Free Item + ₹0 Delivery</option>
              <option value="percent">Percentage Off (%)</option>
              <option value="flat">Flat Amount Off (₹)</option>
            </select>
          </div>

          {discountType !== 'free_all' && (
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                {discountType === 'percent' ? 'Discount (%)' : 'Discount (INR ₹)'}
              </label>
              <input
                type="number"
                required
                min={1}
                max={discountType === 'percent' ? 100 : 1000000}
                value={discountValue}
                onChange={(e) => setDiscountValue(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Max Uses (1 = Single-Use Globally)
            </label>
            <input
              type="number"
              required
              min={1}
              max={10000}
              value={maxUses}
              onChange={(e) => setMaxUses(Number(e.target.value))}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Custom Code (blank = auto random)
            </label>
            <input
              type="text"
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
              placeholder="e.g. VRD-CREATOR-2026"
              maxLength={40}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm uppercase tracking-wider tabular-nums focus:outline-none focus:border-[#0D261F]"
            />
          </div>

          {!customCode.trim() && (
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                How Many Random Codes? (1–20)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={batchCount}
                onChange={(e) => setBatchCount(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Minimum Cart Value (₹)
            </label>
            <input
              type="number"
              min={0}
              max={1000000}
              value={minSubtotalINR}
              onChange={(e) => setMinSubtotalINR(Number(e.target.value))}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Expiry Date (optional)
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Lock to Specific Emails (optional, comma-separated)
            </label>
            <input
              type="text"
              value={allowedEmailsInput}
              onChange={(e) => setAllowedEmailsInput(e.target.value)}
              placeholder="creator1@gmail.com, creator2@gmail.com"
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Internal Note (optional)
            </label>
            <input
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Shared on Instagram reel giveaway"
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-black/8">
          <label className="inline-flex items-center gap-2 text-xs text-[#1C1A17]">
            <input
              type="checkbox"
              checked={discountType === 'free_all' ? true : freeShipping}
              disabled={discountType === 'free_all'}
              onChange={(e) => setFreeShipping(e.target.checked)}
              className="accent-[#0D261F]"
            />
            <span>Include Free Delivery (waives ₹80 India Post / ₹120 Courier)</span>
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:opacity-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>
              {submitting
                ? 'Saving...'
                : customCode.trim()
                ? 'Create Coupon'
                : batchCount > 1
                ? `Generate ${Math.min(20, Math.max(1, Math.round(batchCount)))} Codes`
                : 'Generate Code'}
            </span>
          </button>
        </div>
      </form>

      {/* Active & Past Coupons Table */}
      <div className="bg-white border border-black/8">
        <div className="px-6 py-4 border-b border-black/8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#C5A059]" />
            <h3 className="font-serif text-lg font-medium text-[#1C1A17]">
              Issued Coupon Codes
            </h3>
          </div>
          <span className="text-xs text-[#6B655C] tabular-nums">
            {coupons.length} {coupons.length === 1 ? 'Code' : 'Codes'}
          </span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-12 skeleton-shimmer" />
            <div className="h-12 skeleton-shimmer" />
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5C574F]">
            No coupons created yet. Click <strong>Create Starter Coupons</strong> above to generate
            your First Customer Free & Creator Advertising codes.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/8 text-xs text-[#6B655C] bg-[#FAF7F2]">
                  <th className="py-3 px-5 font-medium">Code</th>
                  <th className="py-3 px-4 font-medium">Campaign</th>
                  <th className="py-3 px-4 font-medium">Benefit</th>
                  <th className="py-3 px-4 font-medium">Usage</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6 text-xs">
                {coupons.map((c) => {
                  const expMs = getExpiryMs(c.expiresAt);
                  const expired = expMs !== null && Date.now() > expMs;
                  const usedUp = c.usedCount >= c.maxUses;
                  const statusLabel = usedUp
                    ? 'Used Up'
                    : expired
                    ? 'Expired'
                    : c.active
                    ? 'Active'
                    : 'Paused';
                  return (
                    <tr key={c.code} className="hover:bg-[#FAF7F2]/60">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0D261F] tracking-wider tabular-nums">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(c.code)}
                            aria-label={`Copy ${c.code}`}
                            className="p-1 text-[#6B655C] hover:text-[#0D261F]"
                          >
                            {copiedCode === c.code ? (
                              <Check className="w-3.5 h-3.5 text-[#0D261F]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        {c.allowedEmails && c.allowedEmails.length > 0 && (
                          <p className="text-[10px] text-[#6B655C] mt-0.5 truncate max-w-[190px]">
                            Restricted: {c.allowedEmails.length} email(s)
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#1C1A17]">{c.label}</p>
                        <p className="text-[10px] text-[#6B655C]">
                          {getCouponKindLabel(c.kind)}
                          {c.maxUses === 1 ? ' · Global 1-time lock' : ' · 1 use / account'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-[#1C1A17] whitespace-nowrap">
                        {getCouponOfferText(c)}
                        {c.minSubtotalINR > 0 && (
                          <span className="block text-[10px] text-[#6B655C]">
                            Min {formatINR(c.minSubtotalINR)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-semibold tabular-nums whitespace-nowrap">
                        {c.usedCount} / {c.maxUses}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${
                            statusLabel === 'Active'
                              ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                              : statusLabel === 'Used Up'
                              ? 'bg-[#F2ECE1] text-[#5C574F] border-black/15'
                              : 'bg-white text-[#8C2F2F] border-[#8C2F2F]/30'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!usedUp && (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(c)}
                              aria-label={c.active ? `Pause ${c.code}` : `Activate ${c.code}`}
                              className="p-1.5 border border-black/12 text-[#47423B] hover:border-[#0D261F] hover:text-[#0D261F]"
                            >
                              {c.active ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete ${c.code}`}
                            className="p-1.5 border border-black/12 text-[#787269] hover:border-[#8C2F2F] hover:text-[#8C2F2F]"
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
      </div>

      {/* Immutable Redemption Audit Trail */}
      <div className="bg-white border border-black/8">
        <div className="px-6 py-4 border-b border-black/8 flex items-center justify-between">
          <div>
            <h3 className="font-serif text-lg font-medium text-[#1C1A17]">
              Redemption Lock History
            </h3>
            <p className="text-xs text-[#6B655C] mt-0.5">
              Immutable Firestore lock records proving which account redeemed each code.
            </p>
          </div>
          <span className="text-xs text-[#6B655C] tabular-nums">
            {locks.length} {locks.length === 1 ? 'Lock' : 'Locks'}
          </span>
        </div>

        {locks.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5C574F]">
            No coupons have been redeemed yet.
          </div>
        ) : (
          <div className="divide-y divide-black/6 text-xs">
            {locks.map((lock) => (
              <div
                key={lock.id}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#0D261F] tabular-nums">
                    {lock.couponCode}{' '}
                    <span className="font-normal text-[#6B655C]">
                      · Order #{lock.orderId.slice(-8).toUpperCase()}
                    </span>
                  </p>
                  <p className="text-[#5C574F]">
                    Redeemed by {lock.userEmail} · {formatTimestamp(lock.createdAt)}
                  </p>
                </div>
                <div className="text-left sm:text-right tabular-nums">
                  <p className="font-semibold text-[#1C1A17]">
                    Saved {formatINR(lock.discountAmount)}
                  </p>
                  <p className="text-[11px] text-[#6B655C]">
                    Paid {formatINR(lock.totalAmount)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Delete Coupon Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setDeleteTarget(null)}
            className="fixed inset-0 bg-[#0D261F]/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 max-w-sm w-full bg-[#FAF7F2] border border-black/12 p-6 space-y-4 shadow-2xl">
            <h3 className="font-serif text-xl font-medium text-[#1C1A17]">
              Delete coupon “{deleteTarget.code}”?
            </h3>
            <p className="text-xs text-[#5C574F] leading-relaxed">
              This removes the coupon code so it can no longer be used. Existing immutable lock
              records and past orders stay preserved.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-black/15 text-xs text-[#47423B]"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-[#8C2F2F] text-white text-xs font-medium"
              >
                Delete Code
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
