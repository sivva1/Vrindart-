import React, { useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeImageUrl } from '../lib/format';
import type { GstRegistrationType } from '../types';

const CRAFT_SPECIALTIES = [
  'White Cement & Plaster Sculptures',
  'Terracotta & Pottery',
  'Brass & Metalwork',
  'Pichwai & Traditional Painting',
  'Handloom & Textiles',
  'Resin & Home Decor',
  'Woodcraft & Carving',
  'Candles, Soaps & Wellness',
  'Handmade Jewellery',
  'Other Handmade Craft',
];

function toStoreSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

export function SellOnVrindartPage() {
  const {
    user,
    authReady,
    myCreatorProfile,
    marketplaceSettings,
    signInWithGoogle,
    navigate,
    showToast,
  } = useStore();

  const [storeName, setStoreName] = useState('');
  const [storeSlug, setStoreSlug] = useState('');
  const [tagline, setTagline] = useState('');
  const [bio, setBio] = useState('');
  const [story, setStory] = useState('');
  const [craftSpecialty, setCraftSpecialty] = useState(CRAFT_SPECIALTIES[0]);
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [instagram, setInstagram] = useState('');
  const [referredBy, setReferredBy] = useState('');

  // Private KYC vault fields (never shown publicly)
  const [legalName, setLegalName] = useState('');
  const [phone, setPhone] = useState('');
  const [businessType, setBusinessType] = useState<
    'individual' | 'sole_proprietorship' | 'partnership' | 'llp' | 'pvt_ltd'
  >('individual');
  const [panNumber, setPanNumber] = useState('');
  const [gstType, setGstType] = useState<GstRegistrationType>('unregistered_enrolment');
  const [gstinOrEnrolmentId, setGstinOrEnrolmentId] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [pincode, setPincode] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankName, setBankName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [complianceAccepted, setComplianceAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const commissionPct = marketplaceSettings.defaultCommissionPercent ?? 5;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      showToast('Please sign in with a verified account before applying.', 'error');
      return;
    }

    const cleanSlug = toStoreSlug(storeSlug || storeName);
    if (cleanSlug.length < 3) {
      showToast('Store URL slug must be at least 3 letters or numbers.', 'error');
      return;
    }

    const cleanPan = panNumber.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      showToast('Enter a valid 10-character PAN (e.g., ABCDE1234F).', 'error');
      return;
    }

    const cleanIfsc = bankIfsc.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      showToast('Enter a valid 11-character IFSC code (e.g., SBIN0001234).', 'error');
      return;
    }

    const digitsOnlyAccount = bankAccountNumber.replace(/\D/g, '');
    if (digitsOnlyAccount.length < 4) {
      showToast('Enter your bank account number (only the last 4 digits are stored here).', 'error');
      return;
    }

    const cleanPin = pincode.replace(/\D/g, '');
    if (!/^[0-9]{6}$/.test(cleanPin)) {
      showToast('Enter a valid 6-digit Indian PIN code.', 'error');
      return;
    }

    if (!complianceAccepted) {
      showToast('Please review and accept the Seller Agreement & compliance declaration.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const creatorRef = doc(db, 'creators', user.uid);
      const existing = await getDoc(creatorRef);
      if (existing.exists()) {
        showToast('You already have a creator store application.', 'info');
        navigate({ page: 'creator-dashboard' });
        return;
      }

      const referralCode = `VRD-${cleanSlug.replace(/-/g, '').slice(0, 6).toUpperCase()}${user.uid
        .slice(-3)
        .toUpperCase()}`;

      const safeLogo = logoUrl.trim() ? sanitizeImageUrl(logoUrl.trim()) : '';
      const socialLinks: Record<string, string> = {};
      if (instagram.trim()) {
        const cleanIg = sanitizeImageUrl(instagram.trim());
        if (cleanIg) socialLinks.instagram = cleanIg;
      }

      await setDoc(creatorRef, {
        ownerUid: user.uid,
        storeName: storeName.trim().slice(0, 80),
        storeSlug: cleanSlug,
        tagline: tagline.trim().slice(0, 140),
        bio: bio.trim().slice(0, 1200),
        ...(story.trim() ? { story: story.trim().slice(0, 2000) } : {}),
        craftSpecialty: craftSpecialty.trim().slice(0, 80),
        city: city.trim().slice(0, 80),
        state: stateName.trim().slice(0, 80),
        ...(safeLogo ? { logoUrl: safeLogo } : {}),
        ...(Object.keys(socialLinks).length > 0 ? { socialLinks } : {}),
        status: 'pending',
        isHandmadeVerified: false,
        referralCode,
        ...(referredBy.trim() ? { referredBy: referredBy.trim().toUpperCase().slice(0, 24) } : {}),
        followersCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'creatorKyc', user.uid), {
        ownerUid: user.uid,
        legalName: legalName.trim().slice(0, 120),
        email: (user.email || '').trim().toLowerCase(),
        phone: phone.trim().slice(0, 30),
        businessType,
        panNumber: cleanPan,
        gstType,
        gstinOrEnrolmentId: gstinOrEnrolmentId.trim().toUpperCase().slice(0, 30),
        addressLine: addressLine.trim().slice(0, 300),
        city: city.trim().slice(0, 80),
        state: stateName.trim().slice(0, 80),
        pincode: cleanPin,
        bankAccountHolder: bankAccountHolder.trim().slice(0, 120),
        bankAccountLast4: digitsOnlyAccount.slice(-4),
        bankIfsc: cleanIfsc,
        bankName: bankName.trim().slice(0, 100),
        ...(upiId.trim() ? { upiId: upiId.trim().slice(0, 100) } : {}),
        complianceAccepted: true,
        complianceAcceptedAt: serverTimestamp(),
        kycStatus: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      showToast('Application submitted! Our team will review your store shortly.', 'success');
      navigate({ page: 'creator-dashboard' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `creators/${user.uid}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (authReady && myCreatorProfile) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-16">
        <div className="bg-white border border-black/10 p-8 sm:p-10 text-center space-y-5">
          <CheckCircle2 className="w-10 h-10 text-[#0D261F] mx-auto" />
          <h1 className="font-serif text-3xl font-medium text-[#1C1A17]">
            {myCreatorProfile.storeName} is registered
          </h1>
          <p className="text-sm text-[#5C574F] max-w-lg mx-auto leading-relaxed">
            Current status:{' '}
            <strong className="uppercase text-[#0D261F]">{myCreatorProfile.status}</strong>. Manage
            your products, store story, custom requests, and pricing directly from your Creator
            Dashboard.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate({ page: 'creator-dashboard' })}
              className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
            >
              Open Creator Dashboard
            </button>
            {myCreatorProfile.status === 'approved' && (
              <button
                type="button"
                onClick={() => navigate({ page: 'creator', slug: myCreatorProfile.storeSlug })}
                className="px-6 py-3 border border-black/15 text-sm font-medium text-[#1C1A17] hover:bg-[#F2ECE1] transition-colors"
              >
                View My Storefront
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-12">
      {/* Hero Banner */}
      <section className="bg-[#0D261F] text-[#FAF7F2] p-8 sm:p-12 border border-[#C5A059]/30 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8 space-y-4">
          <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#C5A059]">
            Vrindart Creator Marketplace
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium leading-tight">
            Open Your Handmade Store on Vrindart
          </h1>
          <p className="text-sm sm:text-base text-[#D5CFC4] max-w-2xl leading-relaxed">
            Built for Indian small creators, home-based artisans, and independent studios. Get your
            own personal storefront URL (<span className="text-[#FDE68A]">vrindart.in/creator/your-store</span>),
            AI product writing &amp; pricing tools, and reach buyers looking for genuine handmade work.
          </p>
        </div>
        <div className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 gap-3 text-center lg:text-left">
          <div className="p-4 bg-white/5 border border-white/12">
            <p className="font-serif text-2xl font-semibold text-[#C5A059] tabular-nums">
              ₹{marketplaceSettings.joiningFeeINR}
            </p>
            <p className="text-xs text-[#D5CFC4]">Zero Joining Fee</p>
          </div>
          <div className="p-4 bg-white/5 border border-white/12">
            <p className="font-serif text-2xl font-semibold text-[#C5A059] tabular-nums">
              ₹{marketplaceSettings.listingFeeINR}
            </p>
            <p className="text-xs text-[#D5CFC4]">Free Product Listings</p>
          </div>
          <div className="p-4 bg-white/5 border border-white/12">
            <p className="font-serif text-2xl font-semibold text-[#C5A059] tabular-nums">
              {commissionPct}%
            </p>
            <p className="text-xs text-[#D5CFC4]">Simple Commission Only on Sales</p>
          </div>
        </div>
      </section>

      {!user ? (
        <section className="bg-white border border-black/10 p-8 sm:p-10 text-center space-y-4">
          <Store className="w-8 h-8 text-[#C5A059] mx-auto" />
          <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Sign in to begin creator onboarding
          </h2>
          <p className="text-sm text-[#5C574F] max-w-lg mx-auto leading-relaxed">
            Currently we verify sellers using Google or verified email sign-in. SMS Phone OTP can be
            enabled once Firebase Phone Authentication is activated in your Firebase Console.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] transition-colors"
            >
              Continue with Google
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'auth' })}
              className="px-6 py-3 border border-black/15 text-sm font-medium text-[#1C1A17] hover:bg-[#F2ECE1] transition-colors"
            >
              Sign In / Create Email Account
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Section 1: Public Storefront */}
          <div className="bg-white border border-black/8 p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-black/8">
              <Sparkles className="w-4 h-4 text-[#C5A059]" />
              <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                1. Public Creator Storefront
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Store Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={storeName}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStoreName(next);
                    if (!storeSlug) setStoreSlug(toStoreSlug(next));
                  }}
                  placeholder="Meera Clay Studio"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Storefront URL Slug *
                </label>
                <div className="flex items-center bg-[#FAF7F2] border border-black/14">
                  <span className="pl-3 text-xs text-[#6B655C] whitespace-nowrap">/creator/</span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={64}
                    value={storeSlug}
                    onChange={(e) => setStoreSlug(toStoreSlug(e.target.value))}
                    placeholder="meera-clay-studio"
                    className="w-full px-1.5 py-2.5 bg-transparent text-sm focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Craft Specialty *
                </label>
                <select
                  value={craftSpecialty}
                  onChange={(e) => setCraftSpecialty(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                >
                  {CRAFT_SPECIALTIES.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Short Tagline *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Small-batch wheel-thrown terracotta decor"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                About Your Studio (shown publicly) *
              </label>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={1200}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell buyers what you make, the materials you use, and why your craft is special..."
                className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Maker Story (optional — featured on Creator Discovery)
              </label>
              <textarea
                rows={2}
                maxLength={2000}
                value={story}
                onChange={(e) => setStory(e.target.value)}
                placeholder="How you started crafting from home..."
                className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Jaipur"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">State *</label>
                <input
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Rajasthan"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Referral Code (optional)
                </label>
                <input
                  type="text"
                  value={referredBy}
                  onChange={(e) => setReferredBy(e.target.value.toUpperCase())}
                  placeholder="VRD-FRIEND"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Logo Image URL (optional, HTTPS)
                </label>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Instagram Profile URL (optional)
                </label>
                <input
                  type="url"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="https://instagram.com/..."
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Strictly Private KYC Vault */}
          <div className="bg-white border border-black/8 p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/8">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#C5A059]" />
                <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
                  2. Private KYC, Tax &amp; Payout Details
                </h2>
              </div>
              <span className="text-[11px] font-medium text-[#0D261F] bg-[#F2ECE1] px-2.5 py-1">
                Private Vault · Never Shown Publicly
              </span>
            </div>

            <p className="text-xs text-[#5C574F] leading-relaxed bg-[#FAF7F2] border border-black/8 p-3.5">
              For your security, only the <strong>last 4 digits</strong> of your bank account are
              saved here until Razorpay Route Linked Account verification is connected. Your PAN,
              GSTIN/enrolment ID, phone, and address are isolated in a private database collection
              accessible only to you and verified Vrindart administrators.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Legal Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98100 00000"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Business Entity *
                </label>
                <select
                  value={businessType}
                  onChange={(e) =>
                    setBusinessType(
                      e.target.value as
                        | 'individual'
                        | 'sole_proprietorship'
                        | 'partnership'
                        | 'llp'
                        | 'pvt_ltd'
                    )
                  }
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                >
                  <option value="individual">Individual / Home Artist</option>
                  <option value="sole_proprietorship">Sole Proprietorship</option>
                  <option value="partnership">Partnership</option>
                  <option value="llp">LLP</option>
                  <option value="pvt_ltd">Private Limited</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  PAN Number *
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={panNumber}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm uppercase focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  GST Status (India) *
                </label>
                <select
                  value={gstType}
                  onChange={(e) => setGstType(e.target.value as GstRegistrationType)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                >
                  <option value="unregistered_enrolment">
                    Eligible Unregistered Seller (Enrolment ID)
                  </option>
                  <option value="regular_gst">Regular GST Registered (GSTIN)</option>
                  <option value="composition_gst">Composition GST</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  {gstType === 'unregistered_enrolment' ? 'Enrolment ID *' : 'GSTIN *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={gstinOrEnrolmentId}
                  onChange={(e) => setGstinOrEnrolmentId(e.target.value.toUpperCase())}
                  placeholder={gstType === 'unregistered_enrolment' ? 'GST Enrolment ID' : '09AAAAA0000A1Z5'}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm uppercase focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Pickup / Registered Street Address *
                </label>
                <input
                  type="text"
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  PIN Code *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="251001"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Account Holder Name *
                </label>
                <input
                  type="text"
                  required
                  value={bankAccountHolder}
                  onChange={(e) => setBankAccountHolder(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Bank Account (last 4 saved) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="XXXX1234"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">IFSC Code *</label>
                <input
                  type="text"
                  required
                  maxLength={11}
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  placeholder="SBIN0001234"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm uppercase focus:outline-none focus:border-[#0D261F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Bank Name *</label>
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="State Bank of India"
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                UPI ID (optional)
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="name@upi"
                className="w-full max-w-sm px-3.5 py-2.5 bg-[#FAF7F2] border border-black/14 text-sm focus:outline-none focus:border-[#0D261F]"
              />
            </div>

            <label className="flex items-start gap-3 pt-2 text-xs text-[#47423B] leading-relaxed">
              <input
                type="checkbox"
                checked={complianceAccepted}
                onChange={(e) => setComplianceAccepted(e.target.checked)}
                className="mt-0.5 accent-[#0D261F]"
              />
              <span>
                I confirm that my products are original handmade or artisan creations, that the
                information provided is accurate, and I accept the Vrindart{' '}
                <a
                  href="/legal?section=seller-agreement"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ page: 'legal', section: 'seller-agreement' });
                  }}
                  className="text-[#0D261F] underline underline-offset-2 font-medium"
                >
                  Seller Agreement, DPDP Privacy Notice &amp; Prohibited Products Policy
                </a>
                . I understand my store requires admin review before products go live and that
                final GST/TCS &amp; payout compliance is subject to CA/legal verification.
              </span>
            </label>

            <div className="pt-4 border-t border-black/8 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-[#5C574F]">
                <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                <span>Admin review protects buyers &amp; genuine handmade creators</span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:bg-black/30 transition-colors"
              >
                <BadgeCheck className="w-4 h-4 text-[#C5A059]" />
                <span>{submitting ? 'Submitting Application...' : 'Submit Creator Application'}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </main>
  );
}
