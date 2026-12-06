import React, { useEffect, useState } from 'react';
import { LogOut, Mail, Package, Shield, UserCheck } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, formatTimestamp } from '../lib/format';
import { lookupIndianPincode } from '../lib/pincode';
import { ORDER_STATUSES, type OrderRecord } from '../types';

export function AuthAccountPage() {
  const {
    user,
    authReady,
    isAdmin,
    userProfile,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    logout,
    saveUserProfile,
    navigate,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    phone: '',
    addressLine: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setProfileForm({
        displayName: userProfile.displayName || '',
        phone: userProfile.phone || '',
        addressLine: userProfile.addressLine || '',
        city: userProfile.city || '',
        state: userProfile.state || '',
        pincode: userProfile.pincode || '',
      });
    }
  }, [userProfile]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setOrders([]);
      return;
    }
    setOrdersLoading(true);
    const q = query(collection(db, 'orders'), where('userId', '==', user.uid), limit(100));
    const unsubscribe = onSnapshot(
      q,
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
  }, [authReady, user]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(name, email, password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await saveUserProfile(profileForm);
    } finally {
      setSavingProfile(false);
    }
  };

  if (!authReady) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-20">
        <div className="h-64 skeleton-shimmer border border-black/6" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-12 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-black/8 overflow-hidden">
          <div className="lg:col-span-5 bg-[#0D261F] text-[#FAF7F2] p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <img
                src="/assets/aistudio/file_00000000b4308210968d78187bce2a5c_1a521132.png"
                alt="Vrindart official brand crest"
                referrerPolicy="no-referrer"
                className="w-24 h-24 object-contain bg-[#FAF7F2] p-2 border border-[#C5A059]/40 mb-6"
              />
              <p className="text-xs uppercase tracking-[0.2em] text-[#C5A059] mb-4">
                Vrindart Patronage
              </p>
              <h1 className="font-serif text-3xl font-medium leading-snug text-balance">
                Access Your Provenance & Order Sanctuary
              </h1>
              <p className="mt-4 text-sm text-[#D5CFC4] leading-relaxed">
                Track Muzaffarnagar, Uttar Pradesh studio packing updates, retrieve Razorpay payment
                receipts, and store preferred delivery addresses.
              </p>
            </div>
            <p className="text-xs text-[#A9A398] mt-10">
              Secured via Firebase Authentication · vrindart.in
            </p>
          </div>

          <div className="lg:col-span-7 p-8 sm:p-10 space-y-6">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-3 px-4 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors flex items-center justify-center gap-2.5"
            >
              <UserCheck className="w-4 h-4 text-[#C5A059]" />
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center gap-4 text-xs text-[#8E887E]">
              <div className="h-px flex-1 bg-black/10" />
              <span>or use email</span>
              <div className="h-px flex-1 bg-black/10" />
            </div>

            <div className="flex border-b border-black/10">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors ${
                  mode === 'login'
                    ? 'border-[#0D261F] text-[#0D261F]'
                    : 'border-transparent text-[#6B655C]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`pb-3 px-4 text-sm font-medium border-b-2 transition-colors ${
                  mode === 'signup'
                    ? 'border-[#0D261F] text-[#0D261F]'
                    : 'border-transparent text-[#6B655C]'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Meera Deshmukh"
                    className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="patron@example.com"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#C5A059] text-[#0D261F] text-sm font-semibold hover:bg-[#B7914A] transition-colors"
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In with Email'
                  : 'Create Patron Account'}
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-12">
      <div className="pb-8 border-b border-black/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#8E6F36] mb-2">
            Patron Sanctuary
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17]">
            Welcome, {userProfile?.displayName || user.displayName || 'Patron'}
          </h1>
          <p className="text-sm text-[#5C574F] mt-1">{user.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate({ page: 'admin' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Open Studio Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-black/15 text-xs font-medium text-[#1C1A17] hover:bg-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Saved Shipping Preferences */}
        <form
          onSubmit={handleProfileSave}
          className="lg:col-span-5 bg-white border border-black/8 p-6 sm:p-7 space-y-4"
        >
          <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
            Default Delivery Profile
          </h2>
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={profileForm.displayName}
              onChange={(e) =>
                setProfileForm((p) => ({ ...p, displayName: e.target.value }))
              }
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">Phone</label>
            <input
              type="tel"
              value={profileForm.phone}
              onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Street Address
            </label>
            <input
              type="text"
              value={profileForm.addressLine}
              onChange={(e) =>
                setProfileForm((p) => ({ ...p, addressLine: e.target.value }))
              }
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">City</label>
              <input
                type="text"
                value={profileForm.city}
                onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
                className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">State</label>
              <input
                type="text"
                value={profileForm.state}
                onChange={(e) => setProfileForm((p) => ({ ...p, state: e.target.value }))}
                className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">PIN</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={profileForm.pincode}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/\D/g, '').slice(0, 6);
                  const info = cleaned.length === 6 ? lookupIndianPincode(cleaned) : null;
                  setProfileForm((p) => ({
                    ...p,
                    pincode: cleaned,
                    city: !p.city.trim() && info?.cityHint ? info.cityHint : p.city,
                    state:
                      !p.state.trim() && info?.valid && info.state !== 'India'
                        ? info.state
                        : p.state,
                  }));
                }}
                className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F] tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
          >
            {savingProfile ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>

        {/* Order History */}
        <section className="lg:col-span-7 space-y-5">
          <h2 className="font-serif text-xl font-medium text-[#1C1A17]">Your Orders</h2>

          {ordersLoading ? (
            <div className="space-y-4">
              <div className="h-28 skeleton-shimmer border border-black/6" />
              <div className="h-28 skeleton-shimmer border border-black/6" />
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white border border-black/8 p-10 text-center">
              <Package className="w-8 h-8 text-[#C5A059] mx-auto mb-3 stroke-[1.3]" />
              <p className="font-serif text-lg text-[#1C1A17]">No orders placed yet</p>
              <p className="text-sm text-[#5C574F] mt-1 mb-5">
                Once you commission a piece, its Razorpay receipt and crating milestones appear here.
              </p>
              <button
                type="button"
                onClick={() => navigate({ page: 'shop' })}
                className="px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const currentStep = Math.max(0, ORDER_STATUSES.indexOf(order.orderStatus));
                return (
                <article
                  key={order.id}
                  className="bg-white border border-black/8 p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/8 text-xs">
                    <div className="flex items-center gap-2 text-[#5C574F]">
                      <span className="font-semibold text-[#1C1A17] tabular-nums">
                        #{order.id.slice(-8).toUpperCase()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Payment {order.paymentStatus}</span>
                    </div>
                    <span className="font-semibold text-[#0D261F]">{order.orderStatus}</span>
                  </div>

                  {/* Step Tracking Bar */}
                  <div className="grid grid-cols-4 gap-2 text-[11px]">
                    {ORDER_STATUSES.map((step, idx) => {
                      const done = idx <= currentStep;
                      return (
                        <div key={step} className="space-y-1.5">
                          <div
                            className={`h-1 w-full ${
                              done ? 'bg-[#0D261F]' : 'bg-black/10'
                            }`}
                          />
                          <p
                            className={`truncate ${
                              done ? 'text-[#0D261F] font-medium' : 'text-[#8E887E]'
                            }`}
                          >
                            {step}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <ul className="space-y-1.5 text-sm text-[#1C1A17]">
                    {order.items.map((item, idx) => (
                      <li key={idx} className="flex justify-between gap-4">
                        <span>
                          {item.title} × {item.qty}
                        </span>
                        <span className="tabular-nums font-medium">
                          {formatINR(item.price * item.qty)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-3 border-t border-black/8 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B655C]">
                    <div className="flex flex-wrap items-center gap-4">
                      <span>
                        Razorpay Ref: <strong className="text-[#1C1A17]">{order.razorpayPaymentId}</strong>
                      </span>
                      <a
                        href={`mailto:vrindart7@gmail.com?subject=${encodeURIComponent(
                          `Order Support #${order.id.slice(-8).toUpperCase()}`
                        )}`}
                        className="inline-flex items-center gap-1 text-[#0D261F] underline underline-offset-4 decoration-[#C5A059] hover:text-[#8E6F36]"
                      >
                        <Mail className="w-3 h-3" />
                        <span>Need help?</span>
                      </a>
                    </div>
                    <span className="text-sm font-semibold text-[#1C1A17] tabular-nums">
                      Total: {formatINR(order.totalAmount)}
                    </span>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
