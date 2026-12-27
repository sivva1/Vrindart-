import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Mail,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { doc, increment, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR } from '../lib/format';
import { getRazorpayConstructor, loadRazorpayScript } from '../lib/razorpay';
import {
  lookupIndianPincode,
  lookupIndianPincodeLive,
  type PincodeLookupResult,
} from '../lib/pincode';
import { CloudflareTurnstile } from '../components/CloudflareTurnstile';
import {
  IndiaPostLogo,
  IndiaPostPickupNotice,
  UnboxingVideoNotice,
} from '../components/DeliveryBadges';
import {
  getShippingMethodLabel,
  SHIPPING_OPTIONS,
  SHIPPING_RATES_INR,
  type CouponDiscountType,
  type CouponKind,
  type OrderRecord,
  type ShippingMethod,
} from '../types';

interface AppliedCoupon {
  code: string;
  label: string;
  kind: CouponKind;
  discountType: CouponDiscountType;
  freeShipping: boolean;
  maxUses: number;
  lockId: string;
  productDiscountINR: number;
  shippingDiscountINR: number;
  discountAmountINR: number;
  totalINR: number;
}

interface SandboxModalState {
  orderId: string;
  previewPaymentId: string;
  previewSignature: string;
  amountINR: number;
  shippingMethod: ShippingMethod;
  shippingINR: number;
  couponCode?: string;
  discountAmountINR?: number;
  shippingDiscountINR?: number;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

async function parseApiJson<T>(resp: Response): Promise<T> {
  const rawText = await resp.text();
  try {
    return JSON.parse(rawText) as T;
  } catch {
    const snippet = rawText.trim().slice(0, 120);
    if (resp.status === 404 || snippet.toLowerCase().includes('the page could not be found')) {
      throw new Error(
        'Payment API endpoint (/api/create-order) not found on this host. Ensure Vercel /api routes or VITE_API_BASE_URL are deployed.'
      );
    }
    throw new Error(`Payment server returned HTTP ${resp.status}: ${snippet || 'Unexpected response'}`);
  }
}

export function CartCheckoutPage() {
  const {
    cart,
    products,
    cartSubtotal,
    updateCartQty,
    removeFromCart,
    clearCart,
    user,
    userProfile,
    signInWithGoogle,
    navigate,
    showToast,
  } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('india_post');

  const [processing, setProcessing] = useState(false);
  const [sandboxModal, setSandboxModal] = useState<SandboxModalState | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string>(
    (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim()
  );
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetNonce, setTurnstileResetNonce] = useState(0);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { turnstileEnabled?: boolean; turnstileSiteKey?: string | null } | null) => {
        if (!active || !cfg) return;
        setTurnstileEnabled(Boolean(cfg.turnstileEnabled));
        if (cfg.turnstileSiteKey) {
          setTurnstileSiteKey(cfg.turnstileSiteKey);
        }
      })
      .catch(() => {
        // Non-blocking config fetch
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (userProfile) {
      setCustomerName((prev) => prev || userProfile.displayName || '');
      setCustomerEmail((prev) => prev || userProfile.email || '');
      setCustomerPhone((prev) => prev || userProfile.phone || '');
      setShippingAddress((prev) => prev || userProfile.addressLine || '');
      setCity((prev) => prev || userProfile.city || '');
      setStateName((prev) => prev || userProfile.state || '');
      setPincode((prev) => prev || userProfile.pincode || '');
    } else if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
      setCustomerEmail((prev) => prev || user.email || '');
    }
  }, [user, userProfile]);

  const shippingCost = SHIPPING_RATES_INR[shippingMethod];
  const baseTotalAmount = cartSubtotal + shippingCost;
  const discountAmount = appliedCoupon ? appliedCoupon.discountAmountINR : 0;
  const shippingDiscount = appliedCoupon ? appliedCoupon.shippingDiscountINR : 0;
  const payableTotal = appliedCoupon ? appliedCoupon.totalINR : baseTotalAmount;
  const isFreeCouponCheckout = Boolean(
    appliedCoupon &&
      appliedCoupon.discountType === 'free_all' &&
      appliedCoupon.freeShipping &&
      payableTotal === 0
  );
  const pinPreview = useMemo(() => lookupIndianPincode(pincode), [pincode]);
  const [livePinResult, setLivePinResult] = useState<PincodeLookupResult | null>(null);

  // Clear applied coupon if cart subtotal or shipping choice changes so displayed totals never drift.
  const cartPricingKey = `${cartSubtotal}:${shippingMethod}`;
  useEffect(() => {
    setAppliedCoupon((prev) => {
      if (!prev) return prev;
      setCouponError('Cart or delivery option changed — please click Apply again.');
      return null;
    });
  }, [cartPricingKey]);

  useEffect(() => {
    if (pincode.length !== 6) {
      setLivePinResult(null);
      return;
    }
    let active = true;
    lookupIndianPincodeLive(pincode).then((res) => {
      if (!active) return;
      setLivePinResult(res);
      if (res.valid) {
        if (res.cityHint) {
          setCity((prev) => (prev.trim() ? prev : res.cityHint || ''));
        }
        if (res.state && res.state !== 'India') {
          setStateName((prev) => (prev.trim() ? prev : res.state));
        }
      }
    });
    return () => {
      active = false;
    };
  }, [pincode]);

  const activePinInfo =
    livePinResult && livePinResult.pincode === pincode ? livePinResult : pinPreview;

  const handlePincodeChange = (rawVal: string) => {
    const cleaned = rawVal.replace(/\D/g, '').slice(0, 6);
    setPincode(cleaned);
    if (cleaned.length === 6) {
      const info = lookupIndianPincode(cleaned);
      if (info.valid) {
        if (!city.trim() && info.cityHint) {
          setCity(info.cityHint);
        }
        if (!stateName.trim() && info.state && info.state !== 'India') {
          setStateName(info.state);
        }
      }
    }
  };

  const persistVerifiedOrder = async (verification: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    paymentMethod: 'razorpay' | 'razorpay_test' | 'coupon_free';
    shippingMethod: ShippingMethod;
    verifiedAmountINR?: number;
    verifiedSubtotalINR?: number;
    verifiedShippingINR?: number;
    verifiedItems?: { productId: string; title: string; qty: number; price: number }[];
    couponCode?: string;
    discountAmountINR?: number;
    shippingDiscountINR?: number;
    lockId?: string;
  }) => {
    if (!user) return;
    const cleanGatewayOrderId = verification.razorpayOrderId.trim();
    const orderDocId = /^[a-zA-Z0-9_-]{4,120}$/.test(cleanGatewayOrderId)
      ? cleanGatewayOrderId
      : `vrd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const authoritativeItems =
      verification.verifiedItems && verification.verifiedItems.length > 0
        ? verification.verifiedItems
        : cart.slice(0, 25).map((item) => ({
            productId: item.productId.slice(0, 128),
            title: item.title.slice(0, 140),
            qty: item.qty,
            price: item.price,
          }));
    const authoritativeShipping =
      typeof verification.verifiedShippingINR === 'number' &&
      (verification.verifiedShippingINR === 80 || verification.verifiedShippingINR === 120)
        ? verification.verifiedShippingINR
        : SHIPPING_RATES_INR[verification.shippingMethod];
    const authoritativeSubtotal =
      typeof verification.verifiedSubtotalINR === 'number' &&
      Number.isFinite(verification.verifiedSubtotalINR) &&
      verification.verifiedSubtotalINR >= 1
        ? verification.verifiedSubtotalINR
        : authoritativeItems.reduce((sum, entry) => sum + entry.price * entry.qty, 0);

    const hasCoupon = Boolean(verification.couponCode && verification.lockId);
    const authoritativeDiscount =
      hasCoupon &&
      typeof verification.discountAmountINR === 'number' &&
      Number.isFinite(verification.discountAmountINR) &&
      verification.discountAmountINR >= 0
        ? Math.min(authoritativeSubtotal + authoritativeShipping, verification.discountAmountINR)
        : 0;
    const authoritativeShippingDiscount =
      hasCoupon &&
      typeof verification.shippingDiscountINR === 'number' &&
      Number.isFinite(verification.shippingDiscountINR) &&
      verification.shippingDiscountINR >= 0
        ? Math.min(authoritativeShipping, verification.shippingDiscountINR)
        : 0;

    const authoritativeTotal =
      verification.paymentMethod === 'coupon_free'
        ? 0
        : hasCoupon
        ? authoritativeSubtotal + authoritativeShipping - authoritativeDiscount
        : typeof verification.verifiedAmountINR === 'number' &&
          Number.isFinite(verification.verifiedAmountINR) &&
          verification.verifiedAmountINR >= 1
        ? verification.verifiedAmountINR
        : authoritativeSubtotal + authoritativeShipping;

    const orderPayload = {
      userId: user.uid,
      customerName: customerName.trim().slice(0, 120),
      customerEmail: customerEmail.trim().slice(0, 160),
      customerPhone: customerPhone.trim().slice(0, 30),
      shippingAddress: shippingAddress.trim().slice(0, 400),
      city: city.trim().slice(0, 80),
      state: stateName.trim().slice(0, 80),
      pincode: pincode.trim().slice(0, 20),
      items: authoritativeItems,
      subtotalAmount: authoritativeSubtotal,
      shippingMethod: verification.shippingMethod,
      shippingCost: authoritativeShipping,
      ...(hasCoupon && verification.couponCode
        ? {
            couponCode: verification.couponCode,
            discountAmount: authoritativeDiscount,
            shippingDiscount: authoritativeShippingDiscount,
          }
        : {}),
      totalAmount: authoritativeTotal,
      currency: 'INR' as const,
      paymentMethod: verification.paymentMethod,
      paymentStatus: 'verified' as const,
      orderStatus: 'Confirmed' as const,
      razorpayOrderId: verification.razorpayOrderId.slice(0, 120),
      razorpayPaymentId: verification.razorpayPaymentId.slice(0, 120),
      razorpaySignature: verification.razorpaySignature.slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      if (hasCoupon && verification.couponCode && verification.lockId) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'orders', orderDocId), orderPayload);
        batch.set(doc(db, 'couponLocks', verification.lockId), {
          couponCode: verification.couponCode,
          userId: user.uid,
          userEmail: (user.email || customerEmail.trim()).slice(0, 160),
          orderId: orderDocId,
          discountAmount: authoritativeDiscount,
          totalAmount: authoritativeTotal,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'coupons', verification.couponCode), {
          usedCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await setDoc(doc(db, 'orders', orderDocId), orderPayload);
      }

      clearCart();
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponError(null);
      setConfirmedOrder({
        id: orderDocId,
        ...orderPayload,
      });
      showToast(
        verification.paymentMethod === 'coupon_free'
          ? 'Free coupon order confirmed!'
          : 'Payment verified and order confirmed.',
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderDocId}`);
      if (hasCoupon) {
        showToast(
          'This coupon code was already used or is no longer available.',
          'error'
        );
      }
    }
  };

  const handleApplyCoupon = async () => {
    const cleaned = couponInput.trim().toUpperCase();
    if (!cleaned) {
      setCouponError('Enter a coupon code first.');
      return;
    }
    if (!user || !user.emailVerified) {
      setCouponError('Please sign in with Google to apply a coupon code.');
      showToast('Sign in first so we can verify your coupon eligibility.', 'info');
      return;
    }
    if (cart.length === 0) {
      setCouponError('Add at least one item to your bag first.');
      return;
    }
    setCouponLoading(true);
    setCouponError(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch(`${API_BASE}/api/apply-coupon`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          couponCode: cleaned,
          shippingMethod,
          items: cart.map((c) => ({
            productId: c.productId,
            title: c.title,
            qty: c.qty,
          })),
        }),
      });
      const data = await parseApiJson<
        Partial<AppliedCoupon> & { valid?: boolean; error?: string }
      >(resp);
      if (!resp.ok || !data.valid || !data.code || !data.lockId) {
        setAppliedCoupon(null);
        setCouponError(data.error || 'Coupon code could not be applied.');
        return;
      }
      setAppliedCoupon({
        code: data.code,
        label: data.label || data.code,
        kind: data.kind || 'promo_discount',
        discountType: data.discountType || 'flat',
        freeShipping: Boolean(data.freeShipping),
        maxUses: Number(data.maxUses) || 1,
        lockId: data.lockId,
        productDiscountINR: Number(data.productDiscountINR) || 0,
        shippingDiscountINR: Number(data.shippingDiscountINR) || 0,
        discountAmountINR: Number(data.discountAmountINR) || 0,
        totalINR: Number(data.totalINR) || 0,
      });
      setCouponInput(data.code);
      setCouponError(null);
      showToast(
        Number(data.totalINR) === 0
          ? `Coupon ${data.code} applied — your entire order & delivery are ₹0!`
          : `Coupon ${data.code} applied — you save ${formatINR(Number(data.discountAmountINR) || 0)}!`,
        'success'
      );
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Unable to validate coupon.');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError(null);
  };

  const verifyPaymentWithBackend = async (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    mode: 'razorpay' | 'razorpay_test';
    shippingMethod: ShippingMethod;
    couponCode?: string;
  }) => {
    if (!user) return;
    const idToken = await user.getIdToken();
    const resp = await fetch(`${API_BASE}/api/verify-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        ...payload,
        items: cart.map((c) => ({
          productId: c.productId,
          title: c.title,
          qty: c.qty,
        })),
        ...(payload.couponCode ? { couponCode: payload.couponCode } : {}),
      }),
    });
    const data = await parseApiJson<{
      verified?: boolean;
      error?: string;
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
      verifiedAmountINR?: number;
      verifiedSubtotalINR?: number;
      verifiedShippingINR?: number;
      verifiedShippingMethod?: ShippingMethod;
      verifiedItems?: { productId: string; title: string; qty: number; price: number }[];
      couponCode?: string;
      discountAmountINR?: number;
      shippingDiscountINR?: number;
      lockId?: string;
    }>(resp);

    if (!resp.ok || !data.verified) {
      throw new Error(data.error || 'Payment signature verification failed.');
    }

    await persistVerifiedOrder({
      razorpayOrderId: data.razorpayOrderId || payload.razorpay_order_id,
      razorpayPaymentId: data.razorpayPaymentId || payload.razorpay_payment_id,
      razorpaySignature: data.razorpaySignature || payload.razorpay_signature,
      paymentMethod: payload.mode,
      shippingMethod: data.verifiedShippingMethod || payload.shippingMethod,
      verifiedAmountINR: data.verifiedAmountINR,
      verifiedSubtotalINR: data.verifiedSubtotalINR,
      verifiedShippingINR: data.verifiedShippingINR,
      verifiedItems: data.verifiedItems,
      couponCode: data.couponCode,
      discountAmountINR: data.discountAmountINR,
      shippingDiscountINR: data.shippingDiscountINR,
      lockId: data.lockId,
    });
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!user || !user.emailVerified) {
      showToast('Please sign in with a verified account to complete checkout.', 'info');
      return;
    }

    if (
      customerName.trim().length < 2 ||
      customerPhone.trim().length < 6 ||
      shippingAddress.trim().length < 5 ||
      city.trim().length < 2 ||
      stateName.trim().length < 2 ||
      pincode.trim().length < 4
    ) {
      showToast('Please complete all required shipping address fields.', 'error');
      return;
    }

    for (const item of cart) {
      const liveProd = products.find((p) => p.id === item.productId);
      if (liveProd && (liveProd.stock <= 0 || item.qty > liveProd.stock)) {
        showToast(
          liveProd.stock <= 0
            ? `"${item.title}" is currently out of stock. Please remove it from your bag.`
            : `Only ${liveProd.stock} unit(s) of "${item.title}" remain in stock.`,
          'error'
        );
        return;
      }
    }

    if (turnstileEnabled && !turnstileToken) {
      showToast('Please complete the Cloudflare security check before paying.', 'info');
      return;
    }

    const activeShippingMethod = shippingMethod;
    const activeCouponCode = appliedCoupon?.code;
    setProcessing(true);
    try {
      const idToken = await user.getIdToken();

      // 100% Free Coupon Order flow (₹0 items + ₹0 delivery) — skips Razorpay completely
      if (isFreeCouponCheckout && activeCouponCode) {
        const freeResp = await fetch(`${API_BASE}/api/redeem-free-order`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            couponCode: activeCouponCode,
            shippingMethod: activeShippingMethod,
            items: cart.map((c) => ({
              productId: c.productId,
              title: c.title,
              qty: c.qty,
            })),
            ...(turnstileToken ? { turnstileToken } : {}),
          }),
        });
        const freeData = await parseApiJson<{
          authorized?: boolean;
          error?: string;
          orderId?: string;
          paymentId?: string;
          signature?: string;
          couponCode?: string;
          lockId?: string;
          verifiedItems?: { productId: string; title: string; qty: number; price: number }[];
          verifiedSubtotalINR?: number;
          verifiedShippingINR?: number;
          verifiedShippingMethod?: ShippingMethod;
          verifiedShippingDiscountINR?: number;
          verifiedDiscountAmountINR?: number;
        }>(freeResp);

        if (!freeResp.ok || !freeData.authorized || !freeData.orderId || !freeData.paymentId || !freeData.signature || !freeData.lockId || !freeData.couponCode) {
          throw new Error(freeData.error || 'Unable to redeem this free coupon code.');
        }

        await persistVerifiedOrder({
          razorpayOrderId: freeData.orderId,
          razorpayPaymentId: freeData.paymentId,
          razorpaySignature: freeData.signature,
          paymentMethod: 'coupon_free',
          shippingMethod: freeData.verifiedShippingMethod || activeShippingMethod,
          verifiedAmountINR: 0,
          verifiedSubtotalINR: freeData.verifiedSubtotalINR,
          verifiedShippingINR: freeData.verifiedShippingINR,
          verifiedItems: freeData.verifiedItems,
          couponCode: freeData.couponCode,
          discountAmountINR: freeData.verifiedDiscountAmountINR,
          shippingDiscountINR: freeData.verifiedShippingDiscountINR,
          lockId: freeData.lockId,
        });
        setProcessing(false);
        return;
      }

      const resp = await fetch(`${API_BASE}/api/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.productId,
            title: c.title,
            qty: c.qty,
            price: c.price,
          })),
          shippingMethod: activeShippingMethod,
          ...(activeCouponCode ? { couponCode: activeCouponCode } : {}),
          ...(turnstileToken ? { turnstileToken } : {}),
        }),
      });

      const orderResp = await parseApiJson<{
        mode?: 'razorpay' | 'razorpay_test';
        orderId?: string;
        amount?: number;
        amountINR?: number;
        shippingINR?: number;
        shippingMethod?: ShippingMethod;
        couponCode?: string;
        discountAmountINR?: number;
        shippingDiscountINR?: number;
        keyId?: string | null;
        previewPaymentId?: string;
        previewSignature?: string;
        error?: string;
      }>(resp);

      if (!resp.ok || !orderResp.orderId) {
        throw new Error(orderResp.error || 'Unable to initiate payment order.');
      }

      const confirmedShippingMethod = orderResp.shippingMethod || activeShippingMethod;
      const confirmedCouponCode = orderResp.couponCode || activeCouponCode;

      if (orderResp.mode === 'razorpay') {
        if (!orderResp.keyId) {
          throw new Error('Razorpay Key ID is missing from server configuration.');
        }
        const loaded = await loadRazorpayScript();
        const rzpCtor = getRazorpayConstructor();
        if (!loaded || !rzpCtor) {
          throw new Error('Unable to load Razorpay Checkout. Please disable blockers or refresh.');
        }
        const rzp = new rzpCtor({
          key: orderResp.keyId,
          amount: orderResp.amount,
          currency: 'INR',
          name: 'Vrindart',
          description: 'Handcrafted Home Decor & Spiritual Art · Muzaffarnagar',
          order_id: orderResp.orderId,
          prefill: {
            name: customerName.trim(),
            email: customerEmail.trim(),
            contact: customerPhone.trim(),
          },
          theme: { color: '#0D261F' },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await verifyPaymentWithBackend({
                ...response,
                mode: 'razorpay',
                shippingMethod: confirmedShippingMethod,
                couponCode: confirmedCouponCode,
              });
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
            } finally {
              setProcessing(false);
            }
          },
          modal: {
            ondismiss: () => {
              setProcessing(false);
              showToast('Payment window closed.', 'info');
            },
          },
        });
        rzp.open();
        return;
      }

      // Preview Sandbox flow when Razorpay secrets are not yet configured in environment
      setSandboxModal({
        orderId: orderResp.orderId,
        previewPaymentId: orderResp.previewPaymentId || '',
        previewSignature: orderResp.previewSignature || '',
        amountINR: orderResp.amountINR ?? payableTotal,
        shippingMethod: confirmedShippingMethod,
        shippingINR: orderResp.shippingINR ?? SHIPPING_RATES_INR[confirmedShippingMethod],
        couponCode: confirmedCouponCode,
        discountAmountINR: orderResp.discountAmountINR,
        shippingDiscountINR: orderResp.shippingDiscountINR,
      });
      setProcessing(false);
    } catch (err) {
      setProcessing(false);
      if (turnstileEnabled) {
        setTurnstileResetNonce((n) => n + 1);
      }
      showToast(err instanceof Error ? err.message : 'Checkout error.', 'error');
    }
  };

  if (confirmedOrder) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-16">
        <div className="bg-white border border-black/10 p-8 sm:p-10 space-y-6">
          <div className="flex items-center gap-3 text-[#0D261F]">
            <CheckCircle2 className="w-7 h-7 text-[#C5A059]" />
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#8E6F36]">
                Order Confirmed
              </p>
              <h1 className="font-serif text-3xl font-medium">
                Thank you, {confirmedOrder.customerName}
              </h1>
            </div>
          </div>

          <p className="text-sm text-[#5C574F] leading-relaxed">
            {confirmedOrder.paymentMethod === 'coupon_free'
              ? `Your single-use coupon code (${confirmedOrder.couponCode}) has been verified and locked. No payment was charged, and your edition is now queued at our Muzaffarnagar, Uttar Pradesh atelier for cushioned packing.`
              : 'Your payment has been cryptographically verified and your edition is now queued at our Muzaffarnagar, Uttar Pradesh atelier for inspection and cushioned packing.'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-black/8 text-xs">
            <div>
              <span className="text-[#6B655C] block mb-1">Order Reference</span>
              <span className="font-semibold text-[#1C1A17] tabular-nums">
                #{confirmedOrder.id.slice(-8).toUpperCase()}
              </span>
            </div>
            <div>
              <span className="text-[#6B655C] block mb-1">
                {confirmedOrder.paymentMethod === 'coupon_free'
                  ? 'Coupon Reference'
                  : 'Razorpay Payment ID'}
              </span>
              <span className="font-semibold text-[#1C1A17] tabular-nums">
                {confirmedOrder.paymentMethod === 'coupon_free'
                  ? confirmedOrder.couponCode || confirmedOrder.razorpayPaymentId
                  : confirmedOrder.razorpayPaymentId}
              </span>
            </div>
            <div>
              <span className="text-[#6B655C] block mb-1">Total Paid</span>
              <span className="font-semibold text-[#0D261F] tabular-nums">
                {confirmedOrder.totalAmount === 0
                  ? '₹0 (100% Free)'
                  : formatINR(confirmedOrder.totalAmount)}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-b border-black/8 pb-4 text-xs">
            <p className="font-semibold uppercase tracking-[0.12em] text-[#6B655C]">
              Ordered Pieces
            </p>
            {confirmedOrder.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="flex justify-between gap-4 text-sm text-[#1C1A17]">
                <span>
                  {item.title} × {item.qty}
                </span>
                <span className="tabular-nums font-medium">
                  {formatINR(item.price * item.qty)}
                </span>
              </div>
            ))}
            <div className="flex justify-between items-center gap-4 text-xs text-[#5C574F] pt-2 border-t border-black/6">
              <span className="inline-flex items-center gap-2">
                {confirmedOrder.shippingMethod === 'india_post' && <IndiaPostLogo compact />}
                <span>{getShippingMethodLabel(confirmedOrder.shippingMethod)}</span>
              </span>
              <span className="tabular-nums font-medium text-[#1C1A17]">
                {formatINR(confirmedOrder.shippingCost ?? 0)}
              </span>
            </div>
            {confirmedOrder.couponCode && (confirmedOrder.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between items-center gap-4 text-xs text-[#0D261F] font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Coupon ({confirmedOrder.couponCode})</span>
                </span>
                <span className="tabular-nums">
                  −{formatINR(confirmedOrder.discountAmount ?? 0)}
                </span>
              </div>
            )}
          </div>

          {confirmedOrder.shippingMethod === 'india_post' && (
            <IndiaPostPickupNotice compact />
          )}

          <UnboxingVideoNotice variant="compact" />

          <div className="flex flex-wrap gap-3 pt-2 print:hidden">
            <button
              type="button"
              onClick={() => navigate({ page: 'auth' })}
              className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
            >
              View Order History
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-3 border border-black/15 text-sm font-medium text-[#1C1A17] hover:bg-[#F2ECE1] transition-colors"
            >
              <Printer className="w-4 h-4 text-[#C5A059]" />
              <span>Print Receipt</span>
            </button>
            <a
              href={`mailto:support@vrindart.in?subject=${encodeURIComponent(
                `Vrindart Order #${confirmedOrder.id.slice(-8).toUpperCase()}`
              )}`}
              className="inline-flex items-center gap-2 px-5 py-3 border border-black/15 text-sm font-medium text-[#1C1A17] hover:bg-[#F2ECE1] transition-colors"
            >
              <Mail className="w-4 h-4 text-[#C5A059]" />
              <span>Studio Support</span>
            </a>
            <button
              type="button"
              onClick={() => navigate({ page: 'shop' })}
              className="px-6 py-3 border border-black/15 text-sm font-medium text-[#1C1A17] hover:bg-[#F2ECE1] transition-colors"
            >
              Continue Exploring
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16">
      <div className="pb-8 border-b border-black/8">
        <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36] mb-2">
          Secure Checkout
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17]">
          Your Bag & Delivery Details
        </h1>
      </div>

      {cart.length === 0 ? (
        <div className="py-20 text-center bg-white border border-black/6 mt-10 px-6">
          <p className="font-serif text-2xl text-[#1C1A17] mb-2">Your bag is currently empty</p>
          <p className="text-sm text-[#5C574F] mb-6">
            Select handcrafted white cement idols, elephant decor, or brass pieces from our collection to proceed.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'shop' })}
            className="px-7 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
          >
            Browse Collection
          </button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left: Shipping Address Form */}
          <form
            onSubmit={handleCheckoutSubmit}
            className="lg:col-span-7 bg-white border border-black/8 p-6 sm:p-8 space-y-6"
          >
            {!user && (
              <div className="p-5 bg-[#F2ECE1] border border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="font-serif text-base font-medium text-[#1C1A17]">
                    Sign in to link your order & tracking
                  </p>
                  <p className="text-xs text-[#5C574F] mt-0.5">
                    Verified authentication is required for Razorpay verification.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="px-5 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Continue with Google
                </button>
              </div>
            )}

            <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
              Shipping Recipient
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Aarav Singhania"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="aarav@example.com"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98100 00000"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                  PIN Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pincode}
                  onChange={(e) => handlePincodeChange(e.target.value)}
                  placeholder="251001"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F] tabular-nums"
                />
                {pincode.length === 6 && (
                  activePinInfo.valid ? (
                    <p className="mt-1 text-[11px] text-[#0D261F]">
                      {activePinInfo.zoneLabel}
                      {activePinInfo.postOffices && activePinInfo.postOffices.length > 0
                        ? ` · ${activePinInfo.postOffices[0].name} PO`
                        : ''}
                      {' · Est. '}
                      {activePinInfo.estimates?.[shippingMethod]?.dateWindow ||
                        activePinInfo.etaLabel}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-[#8C2F2F]">
                      {activePinInfo.error || 'Enter a valid 6-digit Indian PIN code.'}
                    </p>
                  )
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                Street Address & Landmark
              </label>
              <input
                type="text"
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="24 New Mandi, Near Patel Nagar"
                className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">City</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Muzaffarnagar"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">State</label>
                <input
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Uttar Pradesh"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-black/8 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#C5A059]" />
                  <h3 className="font-serif text-base font-medium text-[#1C1A17]">
                    Select Delivery Option
                  </h3>
                </div>
                <span className="text-[11px] text-[#6B655C]">Pan-India Dispatch</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SHIPPING_OPTIONS.map((opt) => {
                  const selected = shippingMethod === opt.id;
                  const optEta = activePinInfo.valid
                    ? activePinInfo.estimates?.[opt.id]
                    : undefined;
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-start justify-between gap-3 p-3.5 border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#F2ECE1]/70 border-[#0D261F]'
                          : 'bg-[#FAF7F2] border-black/12 hover:border-black/30'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="shippingMethod"
                          value={opt.id}
                          checked={selected}
                          onChange={() => setShippingMethod(opt.id)}
                          className="mt-1 accent-[#0D261F]"
                        />
                        <div className="space-y-1">
                          {opt.id === 'india_post' && <IndiaPostLogo compact />}
                          <span className="block text-sm font-medium text-[#1C1A17]">
                            {opt.label}
                          </span>
                          <span className="block text-[11px] text-[#5C574F] leading-snug">
                            {opt.subtitle}
                          </span>
                          {optEta && (
                            <span className="block text-[11px] font-medium text-[#0D261F]">
                              Est. {optEta.dateWindow} ({optEta.etaLabel})
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-[#0D261F] tabular-nums shrink-0">
                        {formatINR(opt.priceINR)}
                      </span>
                    </label>
                  );
                })}
              </div>

              {shippingMethod === 'india_post' && <IndiaPostPickupNotice compact />}
            </div>

            <UnboxingVideoNotice variant="compact" />

            <div className="pt-4 border-t border-black/8 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4">
              {turnstileEnabled && turnstileSiteKey && (
                <div className="w-full basis-full">
                  <CloudflareTurnstile
                    siteKey={turnstileSiteKey}
                    resetNonce={turnstileResetNonce}
                    onTokenChange={setTurnstileToken}
                  />
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-[#5C574F]">
                <Lock className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>
                  {isFreeCouponCheckout
                    ? '100% covered by single-use coupon — no payment required'
                    : 'Razorpay 256-bit encrypted signature verification'}
                </span>
              </div>
              <button
                type="submit"
                disabled={processing || !user || (turnstileEnabled && !turnstileToken)}
                className="px-7 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:bg-black/30 transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                {processing
                  ? isFreeCouponCheckout
                    ? 'Claiming Free Order...'
                    : 'Preparing Payment...'
                  : isFreeCouponCheckout
                  ? 'Claim Free Order (₹0)'
                  : `Pay ${formatINR(payableTotal)}`}
              </button>
            </div>
          </form>

          {/* Right: Order Summary */}
          <aside className="lg:col-span-5 bg-white border border-black/8 p-6 sm:p-8 space-y-6">
            <h2 className="font-serif text-xl font-medium text-[#1C1A17]">Order Summary</h2>

            <ul className="divide-y divide-black/8">
              {cart.map((item) => {
                const liveProd = products.find((p) => p.id === item.productId);
                const itemOutOfStock = Boolean(liveProd && liveProd.stock <= 0);
                return (
                <li key={item.productId} className="py-4 first:pt-0 flex gap-4">
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 object-cover bg-[#F2ECE1] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-serif text-sm font-medium text-[#1C1A17] truncate">
                        {item.title}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId)}
                        aria-label={`Remove ${item.title}`}
                        className="text-[#787269] hover:text-[#8C2F2F]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-[#6B655C] mt-0.5">{item.artisanOrigin}</p>
                    {itemOutOfStock && (
                      <p className="text-[11px] font-medium text-[#8C2F2F] mt-1">
                        Out of Stock — please remove to continue
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center border border-black/12">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.qty - 1)}
                          aria-label="Decrease quantity"
                          className="px-2 py-1 hover:bg-[#F2ECE1]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs tabular-nums">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.qty + 1)}
                          aria-label="Increase quantity"
                          className="px-2 py-1 hover:bg-[#F2ECE1]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-[#1C1A17] tabular-nums">
                        {formatINR(item.price * item.qty)}
                      </span>
                    </div>
                  </div>
                </li>
                );
              })}
            </ul>

            {/* Coupon Code Box */}
            <div className="pt-4 border-t border-black/8 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#47423B]">
                <Tag className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Have a Coupon Code?</span>
              </div>
              {appliedCoupon ? (
                <div className="p-3 bg-[#F2ECE1] border border-[#0D261F]/25 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0D261F] tabular-nums truncate">
                      {appliedCoupon.code} Applied
                    </p>
                    <p className="text-[11px] text-[#5C574F] truncate">
                      {appliedCoupon.label}
                      {isFreeCouponCheckout ? ' · Free Item & Delivery' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="text-xs font-medium text-[#8C2F2F] hover:underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      if (couponError) setCouponError(null);
                    }}
                    placeholder="ENTER CODE"
                    maxLength={40}
                    aria-label="Coupon code"
                    className="flex-1 min-w-0 px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs uppercase tracking-wider tabular-nums focus:outline-none focus:border-[#0D261F]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={couponLoading || !couponInput.trim()}
                    className="px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:bg-black/25 transition-colors whitespace-nowrap shrink-0"
                  >
                    {couponLoading ? 'Checking...' : 'Apply'}
                  </button>
                </div>
              )}
              {couponError && (
                <p className="text-[11px] text-[#8C2F2F]">{couponError}</p>
              )}
            </div>

            <div className="pt-4 border-t border-black/8 space-y-2.5 text-sm">
              <div className="flex justify-between text-[#5C574F]">
                <span>Product Subtotal</span>
                <span className="tabular-nums">{formatINR(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-[#5C574F]">
                <span>{getShippingMethodLabel(shippingMethod)}</span>
                <span className="tabular-nums text-[#1C1A17] font-medium">
                  {shippingDiscount >= shippingCost && shippingCost > 0
                    ? '₹0 (Free)'
                    : formatINR(shippingCost)}
                </span>
              </div>
              {appliedCoupon && discountAmount > 0 && (
                <div className="flex justify-between text-[#0D261F] font-medium">
                  <span>Coupon Discount ({appliedCoupon.code})</span>
                  <span className="tabular-nums">−{formatINR(discountAmount)}</span>
                </div>
              )}
              <div className="pt-3 border-t border-black/8 flex justify-between text-base font-semibold text-[#1C1A17]">
                <span>Total Payable (INR)</span>
                <span className="tabular-nums text-[#0D261F]">
                  {payableTotal === 0 ? '₹0 (Free)' : formatINR(payableTotal)}
                </span>
              </div>
            </div>

            <UnboxingVideoNotice variant="compact" />
          </aside>
        </div>
      )}

      {/* Razorpay Test Mode Verification Modal (when RAZORPAY_KEY_ID is not yet set in secrets) */}
      {sandboxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setSandboxModal(null)}
            className="fixed inset-0 bg-[#0D261F]/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 max-w-md w-full bg-[#FAF7F2] border border-black/12 p-7 shadow-2xl space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#8E6F36]">
                  Razorpay Test Verification
                </p>
                <h3 className="font-serif text-2xl font-medium text-[#1C1A17] mt-1">
                  Authorize Test Payment
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSandboxModal(null)}
                className="p-1 text-[#5C574F]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-white border border-black/8 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B655C]">Order ID</span>
                <span className="font-medium text-[#1C1A17] tabular-nums">
                  {sandboxModal.orderId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B655C]">Delivery Option</span>
                <span className="font-medium text-[#1C1A17] tabular-nums">
                  {getShippingMethodLabel(sandboxModal.shippingMethod)} ({formatINR(sandboxModal.shippingINR)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B655C]">Amount Payable</span>
                <span className="font-semibold text-[#1C1A17] tabular-nums">
                  {formatINR(sandboxModal.amountINR)}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#5C574F] leading-relaxed">
              Live Razorpay API keys are not yet set in server secrets, so this checkout verifies a
              server-signed HMAC-SHA256 test transaction end-to-end.
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  const modal = sandboxModal;
                  setSandboxModal(null);
                  setProcessing(true);
                  try {
                    await verifyPaymentWithBackend({
                      razorpay_order_id: modal.orderId,
                      razorpay_payment_id: modal.previewPaymentId,
                      razorpay_signature: modal.previewSignature,
                      mode: 'razorpay_test',
                      shippingMethod: modal.shippingMethod,
                      couponCode: modal.couponCode,
                    });
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Verification failed.',
                      'error'
                    );
                  } finally {
                    setProcessing(false);
                  }
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                <span>Confirm & Verify</span>
              </button>
              <button
                type="button"
                onClick={() => setSandboxModal(null)}
                className="px-4 py-3 border border-black/15 text-sm text-[#47423B]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
