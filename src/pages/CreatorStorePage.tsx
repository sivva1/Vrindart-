import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  ExternalLink,
  Heart,
  MapPin,
  MessageSquarePlus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ProductCard } from '../components/ProductCard';
import { sanitizeImageUrl } from '../lib/format';

export function CreatorStorePage({ slug }: { slug: string }) {
  const { approvedCreators, products, user, signInWithGoogle, navigate, showToast } = useStore();
  const isFlagship = slug === 'vrindart-studio';
  const creator = useMemo(
    () => (isFlagship ? null : approvedCreators.find((c) => c.storeSlug === slug) || null),
    [approvedCreators, isFlagship, slug]
  );

  const storeProducts = useMemo(() => {
    if (isFlagship) return products.filter((p) => !p.creatorId);
    if (!creator) return [];
    return products.filter((p) => p.creatorId === creator.id);
  }, [creator, isFlagship, products]);

  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDetails, setCustomDetails] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customBudget, setCustomBudget] = useState('');
  const [sendingCustom, setSendingCustom] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user || !creator) {
      setFollowing(false);
      return;
    }
    getDoc(doc(db, 'creatorFollows', `${user.uid}_${creator.id}`))
      .then((snap) => {
        if (active) setFollowing(snap.exists());
      })
      .catch(() => {
        if (active) setFollowing(false);
      });
    return () => {
      active = false;
    };
  }, [creator, user]);

  const handleToggleFollow = async () => {
    if (!creator) return;
    if (!user || !user.emailVerified) {
      await signInWithGoogle();
      return;
    }
    setFollowBusy(true);
    const followId = `${user.uid}_${creator.id}`;
    const ref = doc(db, 'creatorFollows', followId);
    try {
      if (following) {
        await deleteDoc(ref);
        setFollowing(false);
        showToast(`Unfollowed ${creator.storeName}.`, 'info');
      } else {
        await setDoc(ref, {
          userId: user.uid,
          creatorId: creator.id,
          createdAt: serverTimestamp(),
        });
        setFollowing(true);
        showToast(`Following ${creator.storeName}!`, 'success');
      }
    } catch (err) {
      handleFirestoreError(err, following ? OperationType.DELETE : OperationType.CREATE, `creatorFollows/${followId}`);
    } finally {
      setFollowBusy(false);
    }
  };

  const handleSubmitCustomOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creator) return;
    if (!user || !user.emailVerified) {
      showToast('Please sign in with a verified account to send a custom request.', 'error');
      return;
    }
    setSendingCustom(true);
    try {
      await addDoc(collection(db, 'customOrderRequests'), {
        creatorId: creator.id,
        creatorStoreName: creator.storeName,
        buyerUid: user.uid,
        buyerName: (user.displayName || 'Vrindart Patron').slice(0, 120),
        buyerEmail: (user.email || '').slice(0, 160),
        title: customTitle.trim().slice(0, 140),
        details: customDetails.trim().slice(0, 1500),
        quantity: Math.max(1, Math.min(500, Math.round(customQty))),
        ...(Number(customBudget) > 0 ? { budgetINR: Math.round(Number(customBudget)) } : {}),
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCustomModalOpen(false);
      setCustomTitle('');
      setCustomDetails('');
      setCustomQty(1);
      setCustomBudget('');
      showToast('Custom order request sent to the creator!', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'customOrderRequests');
    } finally {
      setSendingCustom(false);
    }
  };

  if (!isFlagship && !creator) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-20 text-center space-y-4">
        <h1 className="font-serif text-3xl font-medium text-[#1C1A17]">
          Creator storefront not found
        </h1>
        <p className="text-sm text-[#5C574F]">
          This store may still be awaiting approval or the link may be incorrect.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'creators' })}
          className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30]"
        >
          Explore Approved Creators
        </button>
      </main>
    );
  }

  const displayStoreName = isFlagship ? 'Vrindart Studio' : creator!.storeName;
  const displayOrigin = isFlagship
    ? 'Muzaffarnagar, Uttar Pradesh'
    : `${creator!.city}, ${creator!.state}`;
  const displayBio = isFlagship
    ? 'Founding workshop crafting small-batch pure white cement idols, Ganesh-Lakshmi pairs, elephant decor, sacred brass urlis, and Pichwai art—trusted across 150+ offline homes.'
    : creator!.bio;
  const displayStory = isFlagship
    ? 'Every idol is poured in silicone molds, naturally cured for crisp detail, and finished either in raw matte stone-white or hand-painted mineral acrylics.'
    : creator!.story;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-12">
      {/* Storefront Header */}
      <section className="bg-white border border-black/10 overflow-hidden">
        {creator?.bannerUrl && (
          <div className="h-44 sm:h-56 w-full bg-[#F2ECE1] overflow-hidden">
            <img
              src={sanitizeImageUrl(creator.bannerUrl)}
              alt={`${displayStoreName} studio banner`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="p-6 sm:p-10 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="flex items-start gap-5">
            {isFlagship ? (
              <img
                src="/icon-192x192.png"
                alt="Vrindart Studio"
                className="w-20 h-20 object-cover border border-[#C5A059]/40 bg-[#FAF7F2] shrink-0"
              />
            ) : creator?.logoUrl ? (
              <img
                src={sanitizeImageUrl(creator.logoUrl)}
                alt={displayStoreName}
                referrerPolicy="no-referrer"
                className="w-20 h-20 object-cover border border-black/10 bg-[#F2ECE1] shrink-0"
              />
            ) : (
              <div className="w-20 h-20 bg-[#0D261F] text-[#C5A059] font-serif text-3xl font-semibold flex items-center justify-center shrink-0">
                {displayStoreName.slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17]">
                  {displayStoreName}
                </h1>
                {(isFlagship || creator?.isHandmadeVerified) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0D261F] text-[#C5A059] text-[10px] font-semibold uppercase tracking-wider">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    <span>{isFlagship ? 'Flagship Studio' : 'Handmade Verified'}</span>
                  </span>
                )}
              </div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#8E6F36]">
                {isFlagship ? 'White Cement Idols & Sacred Art' : creator!.craftSpecialty}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#5C574F]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#C5A059]" />
                  {displayOrigin}
                </span>
                {!isFlagship && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="w-3.5 h-3.5 text-[#C5A059]" />
                    {creator!.followersCount || 0} followers
                  </span>
                )}
                {creator?.socialLinks?.instagram && (
                  <a
                    href={sanitizeImageUrl(creator.socialLinks.instagram)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#0D261F] underline underline-offset-4 decoration-[#C5A059]"
                  >
                    <span>Instagram</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <p className="text-sm text-[#47423B] max-w-2xl leading-relaxed pt-1">{displayBio}</p>
              {displayStory && (
                <p className="text-xs text-[#5C574F] max-w-2xl leading-relaxed border-l-2 border-[#C5A059] pl-3">
                  {displayStory}
                </p>
              )}
            </div>
          </div>

          {!isFlagship && creator && (
            <div className="flex flex-wrap lg:flex-col gap-2.5 shrink-0">
              <button
                type="button"
                disabled={followBusy}
                onClick={handleToggleFollow}
                className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium border transition-colors ${
                  following
                    ? 'bg-[#0D261F] text-[#C5A059] border-[#0D261F]'
                    : 'bg-white text-[#1C1A17] border-black/15 hover:border-[#0D261F]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${following ? 'fill-[#C5A059]' : ''}`} />
                <span>{following ? 'Following' : 'Follow Creator'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    showToast('Sign in to send a custom order request.', 'info');
                    navigate({ page: 'auth' });
                    return;
                  }
                  setCustomModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Request Custom Order</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Store Catalog */}
      <section className="space-y-6">
        <div className="flex items-center justify-between border-b border-black/8 pb-4">
          <h2 className="font-serif text-2xl font-medium text-[#1C1A17] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#C5A059]" />
            <span>Collection by {displayStoreName}</span>
          </h2>
          <span className="text-xs text-[#6B655C] tabular-nums">
            {storeProducts.length} {storeProducts.length === 1 ? 'edition' : 'editions'}
          </span>
        </div>

        {storeProducts.length === 0 ? (
          <div className="bg-white border border-black/8 p-12 text-center text-sm text-[#5C574F]">
            This creator is currently preparing their first listings.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {storeProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Custom Order Request Modal */}
      {customModalOpen && creator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setCustomModalOpen(false)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <form
            onSubmit={handleSubmitCustomOrder}
            className="relative z-10 w-full max-w-lg bg-[#FAF7F2] border border-black/15 p-6 sm:p-8 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/10">
              <h3 className="font-serif text-2xl font-medium text-[#1C1A17]">
                Custom Order · {creator.storeName}
              </h3>
              <button type="button" onClick={() => setCustomModalOpen(false)} className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                What would you like made? *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Custom pastel Ganesh return gift set"
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Quantity *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={500}
                  value={customQty}
                  onChange={(e) => setCustomQty(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Approx. Budget (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  value={customBudget}
                  onChange={(e) => setCustomBudget(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Design, size, colors &amp; deadline details *
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={1500}
                value={customDetails}
                onChange={(e) => setCustomDetails(e.target.value)}
                placeholder="Share dimensions, colors, gift packaging notes, and preferred delivery date..."
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="px-4 py-2 border border-black/15 text-sm text-[#47423B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingCustom}
                className="px-5 py-2 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:opacity-40"
              >
                {sendingCustom ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
