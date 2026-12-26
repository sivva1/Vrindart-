import React, { useEffect, useState } from 'react';
import { LogOut, Mail, Package, Shield, Star, UserCheck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR, formatTimestamp } from '../lib/format';
import { lookupIndianPincode } from '../lib/pincode';
import {
  IndiaPostLogo,
  IndiaPostPickupNotice,
  UnboxingVideoNotice,
} from '../components/DeliveryBadges';
import { getShippingMethodLabel, ORDER_STATUSES, type ProductReview } from '../types';

interface ReviewModalTarget {
  orderId: string;
  itemIndex: number;
  productId: string;
  productTitle: string;
  existingReview: ProductReview | null;
}

export function AuthAccountPage() {
  const {
    user,
    authReady,
    isAdmin,
    userProfile,
    userOrders,
    reviews,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    logout,
    saveUserProfile,
    submitVerifiedReview,
    navigate,
    showToast,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    phone: '',
    addressLine: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<ReviewModalTarget | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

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

  const openReviewModal = (target: ReviewModalTarget) => {
    setReviewTarget(target);
    if (target.existingReview) {
      setReviewRating(target.existingReview.rating);
      setReviewTitle(target.existingReview.title);
      setReviewComment(target.existingReview.comment);
    } else {
      setReviewRating(5);
      setReviewTitle('');
      setReviewComment('');
    }
  };

  const handleReviewModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingReview(true);
    try {
      await submitVerifiedReview({
        productId: reviewTarget.productId,
        orderId: reviewTarget.orderId,
        itemIndex: reviewTarget.itemIndex,
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
        reviewerName:
          profileForm.displayName.trim() ||
          userProfile?.displayName ||
          user?.displayName ||
          'Verified Patron',
        reviewerCity: profileForm.city.trim() || userProfile?.city || '',
      });
      setReviewTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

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

          <UnboxingVideoNotice variant="compact" />

          {userOrders.length === 0 ? (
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
              {userOrders.map((order) => {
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

                  <ul className="space-y-2 text-sm text-[#1C1A17]">
                    {order.items.map((item, idx) => {
                      const reviewId = `${order.id}_${idx}`;
                      const existingReview = reviews.find((r) => r.id === reviewId) || null;
                      return (
                        <li key={idx} className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate">
                              {item.title} × {item.qty}
                            </span>
                            {order.paymentStatus === 'verified' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openReviewModal({
                                    orderId: order.id,
                                    itemIndex: idx,
                                    productId: item.productId,
                                    productTitle: item.title,
                                    existingReview,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#C5A059]/60 bg-[#FAF7F2] text-[11px] font-medium text-[#0D261F] hover:bg-[#F2ECE1] transition-colors shrink-0"
                              >
                                <Star className="w-3 h-3 fill-[#C5A059] text-[#C5A059]" />
                                <span>
                                  {existingReview
                                    ? `Rated ${existingReview.rating}/5 · Edit`
                                    : 'Rate Piece'}
                                </span>
                              </button>
                            )}
                          </div>
                          <span className="tabular-nums font-medium">
                            {formatINR(item.price * item.qty)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="pt-3 border-t border-black/8 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B655C]">
                    <div className="flex flex-wrap items-center gap-4">
                      <span>
                        Razorpay Ref: <strong className="text-[#1C1A17]">{order.razorpayPaymentId}</strong>
                      </span>
                      {(order.shippingMethod || typeof order.shippingCost === 'number') && (
                        <span className="inline-flex items-center gap-1.5">
                          {order.shippingMethod === 'india_post' && <IndiaPostLogo compact />}
                          <span>
                            {getShippingMethodLabel(order.shippingMethod)}:{' '}
                            <strong className="text-[#1C1A17] tabular-nums">
                              {formatINR(order.shippingCost ?? 0)}
                            </strong>
                          </span>
                        </span>
                      )}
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

                  {order.shippingMethod === 'india_post' && (
                    <IndiaPostPickupNotice compact />
                  )}
                </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Verified Purchase Rating Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setReviewTarget(null)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <form
            onSubmit={handleReviewModalSubmit}
            className="relative z-10 max-w-md w-full bg-[#FAF7F2] border border-black/15 p-6 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-black/10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#8E6F36]">
                  Verified Buyer Rating
                </p>
                <h3 className="font-serif text-xl font-medium text-[#1C1A17] mt-0.5">
                  {reviewTarget.productTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                aria-label="Close rating modal"
                className="p-1 text-[#5C574F]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1.5">
                Select Star Rating
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= reviewRating
                          ? 'fill-[#C5A059] text-[#C5A059]'
                          : 'text-black/20'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs font-medium text-[#1C1A17] tabular-nums">
                  {reviewRating} / 5
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Headline
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Beautiful white cement detailing"
                className="w-full px-3 py-2 bg-white border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Your Review
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={1000}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="How was the idol sculpting quality and cushioned delivery?"
                className="w-full px-3 py-2 bg-white border border-black/14 text-xs focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 border border-black/15 text-xs text-[#47423B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:opacity-50"
              >
                {submittingReview
                  ? 'Saving...'
                  : reviewTarget.existingReview
                  ? 'Update Rating'
                  : 'Submit Rating'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
