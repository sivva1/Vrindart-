import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Scale,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatTimestamp } from '../lib/format';
import type { GrievanceTicket } from '../types';

type PolicySection =
  | 'overview'
  | 'privacy'
  | 'terms'
  | 'seller'
  | 'shipping'
  | 'grievance';

const GRIEVANCE_CATEGORIES: GrievanceTicket['category'][] = [
  'Order & Delivery',
  'Refund & Return',
  'Creator Conduct',
  'IP / Counterfeit',
  'Privacy / Data (DPDP)',
  'Other',
];

export function LegalCompliancePage({ initialSection }: { initialSection?: string }) {
  const { user, authReady, marketplaceSettings, signInWithGoogle, showToast } = useStore();

  const resolveSection = (raw?: string): PolicySection => {
    if (
      raw === 'privacy' ||
      raw === 'terms' ||
      raw === 'seller' ||
      raw === 'shipping' ||
      raw === 'grievance'
    ) {
      return raw;
    }
    return 'overview';
  };

  const [section, setSection] = useState<PolicySection>(() => resolveSection(initialSection));

  useEffect(() => {
    if (initialSection) setSection(resolveSection(initialSection));
  }, [initialSection]);

  // Grievance ticket form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [orderId, setOrderId] = useState('');
  const [category, setCategory] = useState<GrievanceTicket['category']>('Order & Delivery');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myTickets, setMyTickets] = useState<GrievanceTicket[]>([]);

  useEffect(() => {
    if (user) {
      setName((prev) => prev || user.displayName || '');
      setEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setMyTickets([]);
      return;
    }
    const q = query(
      collection(db, 'grievances'),
      where('userId', '==', user.uid),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: GrievanceTicket[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GrievanceTicket, 'id'>),
        }));
        list.sort((a, b) => {
          const aSec = (a.createdAt as { seconds?: number })?.seconds || 0;
          const bSec = (b.createdAt as { seconds?: number })?.seconds || 0;
          return bSec - aSec;
        });
        setMyTickets(list);
      },
      () => {
        setMyTickets([]);
      }
    );
    return () => unsub();
  }, [authReady, user]);

  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      showToast('Please sign in with a verified email to file a grievance ticket.', 'info');
      return;
    }
    if (
      name.trim().length < 2 ||
      subject.trim().length < 3 ||
      message.trim().length < 10
    ) {
      showToast('Please provide your name, subject, and message (at least 10 characters).', 'error');
      return;
    }
    setSubmitting(true);
    const ticketId = `grv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'grievances', ticketId), {
        userId: user.uid,
        submitterName: name.trim().slice(0, 120),
        submitterEmail: (email.trim() || user.email || '').slice(0, 160),
        orderId: orderId.trim().slice(0, 120),
        category,
        subject: subject.trim().slice(0, 140),
        message: message.trim().slice(0, 2000),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setOrderId('');
      setSubject('');
      setMessage('');
      showToast('Grievance ticket registered with Vrindart Grievance Desk.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `grievances/${ticketId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: { id: PolicySection; label: string }[] = [
    { id: 'overview', label: 'Compliance Overview' },
    { id: 'privacy', label: 'Privacy (DPDP)' },
    { id: 'terms', label: 'Terms & IP' },
    { id: 'seller', label: 'Seller Agreement' },
    { id: 'shipping', label: 'Shipping & Refunds' },
    { id: 'grievance', label: 'Grievance Desk' },
  ];

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-10">
      <div className="border-b border-black/10 pb-8 space-y-3">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#8E6F36]">
          India Marketplace Governance
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1C1A17]">
          Policies, Legal Disclosures &amp; Grievance Redressal
        </h1>
        <p className="text-sm text-[#5C574F] max-w-3xl leading-relaxed">
          Vrindart operates as an Indian marketplace for small creators, handmade artists, and
          home-based businesses. Policies below are transparent draft templates aligned with Indian
          e-commerce rules and explicitly flag items requiring formal CA and legal review prior to
          full commercial marketplace launch.
        </p>
      </div>

      {/* CA / Lawyer Honest Notice */}
      <div className="bg-[#FDF8EC] border border-[#C5A059]/55 p-5 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#8E6F36] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[#47423B] space-y-1 leading-relaxed">
          <p className="font-semibold text-[#1C1A17]">
            CA &amp; Legal Verification Required Before Full Multi-Vendor Launch
          </p>
          <p>
            Vrindart does <strong>not</strong> display invented GSTINs, CINs, or regulatory
            approvals. Before onboarding paying third-party sellers at scale, confirm your entity
            registration, GST TCS collection rules, eligible unregistered seller enrolment ID
            checks, Legal Metrology label declarations, Razorpay Route nodal approval, and DPDP
            Act consent notices with a qualified Chartered Accountant and lawyer.
          </p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-black/8 pb-4">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`px-4 py-2 text-xs font-medium border transition-colors ${
              section === item.id
                ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
                : 'bg-white text-[#47423B] border-black/12 hover:border-[#0D261F]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {section === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-black/8 p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#0D261F]">
              <Scale className="w-4 h-4 text-[#C5A059]" />
              <h2 className="font-serif text-xl font-medium">
                Consumer Protection &amp; E-Commerce Rules
              </h2>
            </div>
            <ul className="space-y-2 text-sm text-[#47423B] list-disc list-inside leading-relaxed">
              <li>Seller identity &amp; store attribution shown on products and cart line items.</li>
              <li>Country of origin field provided on creator listings (defaults to India).</li>
              <li>Transparent pricing with MRP, discount savings, and flat delivery options.</li>
              <li>Designated Grievance Desk ticket workflow with status tracking.</li>
            </ul>
          </div>

          <div className="bg-white border border-black/8 p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#0D261F]">
              <FileText className="w-4 h-4 text-[#C5A059]" />
              <h2 className="font-serif text-xl font-medium">GST, TCS &amp; Seller Verification</h2>
            </div>
            <ul className="space-y-2 text-sm text-[#47423B] list-disc list-inside leading-relaxed">
              <li>Creators declare PAN and GSTIN, composition GST, or unregistered enrolment ID.</li>
              <li>Sensitive KYC documents remain isolated in a private owner/admin-only vault.</li>
              <li>Only the last 4 digits of a creator&apos;s bank account are stored in the vault.</li>
              <li><strong>CA action needed:</strong> Validate TCS deduction/reporting under GST law and any applicable 2026 amendments prior to split payouts.</li>
            </ul>
          </div>

          <div className="bg-white border border-black/8 p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#0D261F]">
              <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
              <h2 className="font-serif text-xl font-medium">DPDP Act &amp; Security Controls</h2>
            </div>
            <ul className="space-y-2 text-sm text-[#47423B] list-disc list-inside leading-relaxed">
              <li>Public creator profiles contain zero email, phone, PAN, or address fields.</li>
              <li>Order history is permanently retained (deletes disabled in security rules).</li>
              <li>Buyers may submit privacy or data deletion inquiries via the Grievance Desk.</li>
              <li><strong>Next hardening steps:</strong> Enable Firebase App Check, Admin 2FA, Phone OTP, and automated Firestore backups before broad public rollout.</li>
            </ul>
          </div>

          <div className="bg-white border border-black/8 p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#0D261F]">
              <Truck className="w-4 h-4 text-[#C5A059]" />
              <h2 className="font-serif text-xl font-medium">Legal Metrology Checklist</h2>
            </div>
            <ul className="space-y-2 text-sm text-[#47423B] list-disc list-inside leading-relaxed">
              <li>Dimensions/weight, MRP, country of origin, and care details supported per listing.</li>
              <li>Optional HSN code input included for GST-registered creators.</li>
              <li><strong>Verify with counsel:</strong> Exact package-label font sizes, manufacturer/packer details, and net quantity formatting for shipped goods.</li>
            </ul>
          </div>
        </div>
      )}

      {section === 'privacy' && (
        <article className="bg-white border border-black/8 p-6 sm:p-8 space-y-4 text-sm text-[#47423B] leading-relaxed">
          <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Privacy Notice (DPDP Act Framework)
          </h2>
          <p>
            Vrindart collects only the information needed to fulfill orders, verify creators, handle
            custom requests, and resolve grievances: account name, verified email, shipping address
            and mobile number for delivery, and creator KYC metadata stored separately in a private
            vault accessible solely to the creator and verified Vrindart administrators.
          </p>
          <p>
            Payment card, UPI, and bank credential processing happens through Razorpay; Vrindart
            does not store raw card numbers, CVVs, or full bank account numbers. Public creator
            storefronts display only non-personal store metadata (store name, craft specialty, city,
            state, bio, and social links).
          </p>
          <p>
            To request correction or erasure of eligible personal data (subject to statutory Indian
            tax and order record retention rules), submit a request under{' '}
            <strong>Privacy / Data (DPDP)</strong> in the Grievance Desk tab or email{' '}
            <a href="mailto:support@vrindart.in" className="underline text-[#0D261F]">
              support@vrindart.in
            </a>
            .
          </p>
        </article>
      )}

      {section === 'terms' && (
        <article className="bg-white border border-black/8 p-6 sm:p-8 space-y-4 text-sm text-[#47423B] leading-relaxed">
          <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Terms of Use, IP &amp; Prohibited Products Policy
          </h2>
          <p>
            Vrindart exclusively welcomes original handmade art, sculpted home decor, spiritual
            pieces, brassware, stonework, and small-batch craft items. Counterfeit goods,
            unauthorized copyrighted reproductions, endangered wildlife products, hazardous
            chemicals, weapons, and illegal items are strictly prohibited.
          </p>
          <p>
            Creators retain ownership of their original artwork and photography while granting
            Vrindart a non-exclusive license to display listings on vrindart.in for sale and
            discovery. Suspected intellectual property infringement may be reported via the{' '}
            <strong>IP / Counterfeit</strong> category in our Grievance Desk.
          </p>
          <p>
            Prices are displayed in Indian Rupees (INR). Orders are finalized only after verified
            online payment signature confirmation.
          </p>
        </article>
      )}

      {section === 'seller' && (
        <article className="bg-white border border-black/8 p-6 sm:p-8 space-y-4 text-sm text-[#47423B] leading-relaxed">
          <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Creator / Seller Marketplace Agreement (Summary)
          </h2>
          <ul className="list-disc list-inside space-y-2">
            <li>
              <strong>Joining &amp; Listing Fees:</strong> ₹{marketplaceSettings.joiningFeeINR}{' '}
              joining fee and ₹{marketplaceSettings.listingFeeINR} per listing.
            </li>
            <li>
              <strong>Commission:</strong> Platform default is{' '}
              {marketplaceSettings.defaultCommissionPercent}% per completed sale (adjustable by
              admin with advance notice).
            </li>
            <li>
              <strong>Truthful Listings:</strong> Creators must provide accurate dimensions,
              materials, stock counts, country of origin, and real product photos/videos.
            </li>
            <li>
              <strong>Approvals &amp; Moderation:</strong> New creator applications and product
              listings require Vrindart approval before going live. Vrindart may suspend stores
              violating safety, quality, or legal standards.
            </li>
            <li>
              <strong>Tax Responsibility:</strong> Creators are responsible for accurate PAN, GSTIN
              or eligible unregistered enrolment declarations, and issuing applicable invoices as
              advised by their CA.
            </li>
          </ul>
        </article>
      )}

      {section === 'shipping' && (
        <article className="bg-white border border-black/8 p-6 sm:p-8 space-y-4 text-sm text-[#47423B] leading-relaxed">
          <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
            Shipping, Unboxing Video &amp; Refund Policy
          </h2>
          <ul className="list-disc list-inside space-y-2">
            <li>
              <strong>Pan-India Shipping Options:</strong> India Post Registered Parcel (₹80) and
              Private Express Courier (₹120). For India Post parcels not delivered to the doorstep,
              buyers should collect the parcel from their nearest Post Office.
            </li>
            <li>
              <strong>Mandatory 360° Unboxing Video:</strong> Refunds or free replacements for
              transit damage are valid <strong>only</strong> with an uncut unboxing video starting
              before the outer seal is broken, clearly showing the shipping label and all 6 sides.
            </li>
            <li>
              <strong>Reporting Window:</strong> Submit the video and order ID within 48 hours of
              delivery to{' '}
              <a href="mailto:support@vrindart.in" className="underline text-[#0D261F]">
                support@vrindart.in
              </a>
              .
            </li>
            <li>
              <strong>Made-to-Order &amp; Custom Pieces:</strong> Custom-commissioned pieces list
              an estimated crafting lead time before dispatch and are non-returnable unless damaged
              in transit (with unboxing video) or materially different from the agreed brief.
            </li>
          </ul>
        </article>
      )}

      {section === 'grievance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSubmitGrievance}
            className="lg:col-span-7 bg-white border border-black/8 p-6 sm:p-8 space-y-5"
          >
            <div className="border-b border-black/8 pb-4 space-y-1">
              <h2 className="font-serif text-2xl font-medium text-[#1C1A17]">
                Register a Grievance Ticket
              </h2>
              <p className="text-xs text-[#6B655C]">
                Grievance Officer: <strong>{marketplaceSettings.grievanceOfficerName}</strong> ·{' '}
                <a
                  href={`mailto:${marketplaceSettings.grievanceOfficerEmail}`}
                  className="underline text-[#0D261F]"
                >
                  {marketplaceSettings.grievanceOfficerEmail}
                </a>
              </p>
            </div>

            {!user && (
              <div className="p-4 bg-[#FAF7F2] border border-black/10 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#5C574F]">
                  Sign in with a verified email so you can track ticket status and responses.
                </p>
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium"
                >
                  Continue with Google
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GrievanceTicket['category'])}
                  className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
                >
                  {GRIEVANCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Order ID (Optional)
                </label>
                <input
                  type="text"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="order_..."
                  className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">Subject</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your concern"
                className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Detailed Message
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Include relevant dates, product titles, or links to unboxing video evidence..."
                className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !user}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium hover:bg-[#163B30] disabled:opacity-40"
            >
              <CheckCircle2 className="w-4 h-4 text-[#C5A059]" />
              <span>{submitting ? 'Submitting...' : 'Submit Grievance Ticket'}</span>
            </button>
          </form>

          <aside className="lg:col-span-5 bg-white border border-black/8 p-6 space-y-4">
            <h3 className="font-serif text-xl font-medium text-[#1C1A17]">My Tickets</h3>
            {!user ? (
              <p className="text-xs text-[#6B655C]">
                Sign in to view tickets you&apos;ve registered with Vrindart.
              </p>
            ) : myTickets.length === 0 ? (
              <p className="text-xs text-[#6B655C]">No grievance tickets submitted yet.</p>
            ) : (
              <ul className="divide-y divide-black/8">
                {myTickets.map((t) => (
                  <li key={t.id} className="py-3 first:pt-0 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 uppercase tracking-wider font-semibold ${
                          t.status === 'resolved'
                            ? 'bg-[#E6F2EC] text-[#0D261F]'
                            : t.status === 'in_review'
                            ? 'bg-[#EBF2F7] text-[#1C4A6E]'
                            : 'bg-[#FDF8EC] text-[#8E6F36]'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                      <span className="text-[#6B655C]">{formatTimestamp(t.createdAt)}</span>
                    </div>
                    <p className="font-medium text-sm text-[#1C1A17]">{t.subject}</p>
                    <p className="text-[#6B655C]">{t.category}</p>
                    {t.adminResponse && (
                      <div className="p-2.5 bg-[#FAF7F2] border border-black/8 text-[#47423B]">
                        <span className="font-semibold text-[#0D261F] block mb-0.5">
                          Desk Response:
                        </span>
                        {t.adminResponse}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
