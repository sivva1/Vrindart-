import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Eye,
  Scale,
  ShieldCheck,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, formatTimestamp } from '../lib/format';
import type {
  AuditLogEntry,
  CreatorKyc,
  CreatorProfile,
  CreatorStatus,
  GrievanceTicket,
  Product,
} from '../types';

async function appendAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: AuditLogEntry['targetType'];
  targetId: string;
  summary: string;
}) {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await setDoc(doc(db, 'auditLogs', logId), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    summary: params.summary.slice(0, 400),
    createdAt: serverTimestamp(),
  });
}

export function AdminCreatorsTab() {
  const { user, isAdmin, marketplaceSettings, showToast } = useStore();
  const [creators, setCreators] = useState<CreatorProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCreator, setSelectedCreator] = useState<CreatorProfile | null>(null);
  const [selectedKyc, setSelectedKyc] = useState<CreatorKyc | null>(null);
  const [kycLoading, setKycLoading] = useState(false);

  const [editStatus, setEditStatus] = useState<CreatorStatus>('pending');
  const [editHandmade, setEditHandmade] = useState(false);
  const [editCommission, setEditCommission] = useState('');
  const [editSuspensionReason, setEditSuspensionReason] = useState('');
  const [editKycStatus, setEditKycStatus] = useState<'pending' | 'verified' | 'rejected'>('pending');
  const [editKycNote, setEditKycNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    const q = query(collection(db, 'creators'), limit(150));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CreatorProfile[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CreatorProfile, 'id'>),
        }));
        list.sort((a, b) => {
          const rank = (s: CreatorStatus) => (s === 'pending' ? 0 : s === 'approved' ? 1 : 2);
          return rank(a.status) - rank(b.status);
        });
        setCreators(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'creators');
      }
    );
    return () => unsub();
  }, [isAdmin]);

  const openInspector = async (creator: CreatorProfile) => {
    setSelectedCreator(creator);
    setEditStatus(creator.status);
    setEditHandmade(Boolean(creator.isHandmadeVerified));
    setEditCommission(
      typeof creator.commissionRate === 'number' ? String(creator.commissionRate) : ''
    );
    setEditSuspensionReason(creator.suspensionReason || '');
    setSelectedKyc(null);
    setKycLoading(true);
    try {
      const kycSnap = await getDoc(doc(db, 'creatorKyc', creator.id));
      if (kycSnap.exists()) {
        const data = { id: kycSnap.id, ...(kycSnap.data() as Omit<CreatorKyc, 'id'>) };
        setSelectedKyc(data);
        setEditKycStatus(data.kycStatus);
        setEditKycNote(data.adminNote || '');
      }
    } catch {
      setSelectedKyc(null);
    } finally {
      setKycLoading(false);
    }
  };

  const handleSaveModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCreator || !user) return;
    setSaving(true);
    try {
      const creatorUpdate: Record<string, unknown> = {
        status: editStatus,
        isHandmadeVerified: editHandmade,
        suspensionReason: editStatus === 'suspended' ? editSuspensionReason.trim().slice(0, 300) : '',
        updatedAt: serverTimestamp(),
      };
      if (editCommission.trim() !== '') {
        const num = Number(editCommission);
        if (Number.isFinite(num) && num >= 0 && num <= 40) {
          creatorUpdate.commissionRate = Math.round(num * 100) / 100;
        }
      }
      await updateDoc(doc(db, 'creators', selectedCreator.id), creatorUpdate);

      if (selectedKyc) {
        await updateDoc(doc(db, 'creatorKyc', selectedCreator.id), {
          kycStatus: editKycStatus,
          adminNote: editKycNote.trim().slice(0, 400),
          updatedAt: serverTimestamp(),
        });
      }

      await appendAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        action: `creator_${editStatus}`,
        targetType: 'creator',
        targetId: selectedCreator.id,
        summary: `Updated ${selectedCreator.storeName}: status=${editStatus}, handmade=${editHandmade}, kyc=${selectedKyc ? editKycStatus : 'n/a'}`,
      });

      showToast(`Saved moderation updates for "${selectedCreator.storeName}".`, 'success');
      setSelectedCreator(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `creators/${selectedCreator.id}`);
    } finally {
      setSaving(false);
    }
  };

  const pendingCount = creators.filter((c) => c.status === 'pending').length;

  return (
    <div className="bg-white border border-black/8">
      <div className="px-6 py-5 border-b border-black/8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
            Creators &amp; Private KYC Review
          </h2>
          <p className="text-xs text-[#6B655C] mt-0.5">
            {creators.length} total creator store(s) · {pendingCount} awaiting approval
          </p>
        </div>
        <span className="text-xs text-[#0D261F] bg-[#F2ECE1] px-3 py-1.5 tabular-nums">
          Default Commission: {marketplaceSettings.defaultCommissionPercent}%
        </span>
      </div>

      {loading ? (
        <div className="p-8">
          <div className="h-32 skeleton-shimmer border border-black/8" />
        </div>
      ) : creators.length === 0 ? (
        <div className="py-16 px-6 text-center space-y-2">
          <Store className="w-7 h-7 text-[#C5A059] mx-auto" />
          <p className="font-serif text-xl text-[#1C1A17]">No creator applications yet</p>
          <p className="text-xs text-[#6B655C]">
            Small creators and artisans can apply anytime at <strong>/sell</strong>.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/8 bg-[#FAF7F2] text-xs text-[#6B655C]">
                <th className="py-3 px-5 font-medium">Store</th>
                <th className="py-3 px-4 font-medium">Craft / City</th>
                <th className="py-3 px-4 font-medium">Commission</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-5 font-medium text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6 text-sm">
              {creators.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF7F2]/60">
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#1C1A17]">{c.storeName}</span>
                      {c.isHandmadeVerified && (
                        <BadgeCheck className="w-4 h-4 text-[#C5A059]" />
                      )}
                    </div>
                    <p className="text-xs text-[#6B655C]">/creator/{c.storeSlug}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#47423B]">
                    <span className="block">{c.craftSpecialty}</span>
                    <span className="text-[#6B655C]">
                      {c.city}, {c.state}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs tabular-nums text-[#1C1A17]">
                    {typeof c.commissionRate === 'number'
                      ? `${c.commissionRate}% (custom)`
                      : `${marketplaceSettings.defaultCommissionPercent}% (default)`}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-block px-2 py-0.5 text-[11px] uppercase tracking-wider font-semibold ${
                        c.status === 'approved'
                          ? 'bg-[#E6F2EC] text-[#0D261F]'
                          : c.status === 'suspended'
                          ? 'bg-[#FDF2F2] text-[#8C2F2F]'
                          : 'bg-[#FDF8EC] text-[#8E6F36]'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => openInspector(c)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-black/14 text-xs font-medium text-[#0D261F] hover:bg-[#F2ECE1]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect &amp; Review</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedCreator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setSelectedCreator(null)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <form
            onSubmit={handleSaveModeration}
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF7F2] border border-black/12 p-6 sm:p-8 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-black/10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#8E6F36]">
                  Creator Moderation &amp; KYC Vault
                </p>
                <h3 className="font-serif text-2xl font-medium text-[#1C1A17]">
                  {selectedCreator.storeName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCreator(null)}
                aria-label="Close modal"
                className="p-1.5 text-[#5C574F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-white border border-black/8 p-4 space-y-2 text-xs text-[#47423B]">
              <p className="font-semibold text-[#1C1A17]">Public Store Summary</p>
              <p>{selectedCreator.bio}</p>
              <p className="text-[#6B655C]">
                {selectedCreator.craftSpecialty} · {selectedCreator.city}, {selectedCreator.state} ·
                Slug: <span className="font-mono">{selectedCreator.storeSlug}</span>
              </p>
            </div>

            <div className="bg-white border border-[#C5A059]/45 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0D261F] uppercase tracking-[0.12em]">
                <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                <span>Private KYC Details (Admin &amp; Owner Only)</span>
              </div>
              {kycLoading ? (
                <p className="text-xs text-[#6B655C]">Loading encrypted vault...</p>
              ) : !selectedKyc ? (
                <p className="text-xs text-[#8C2F2F]">
                  No KYC record found for this creator yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#6B655C] block">Legal Name</span>
                    <span className="font-medium text-[#1C1A17]">{selectedKyc.legalName}</span>
                  </div>
                  <div>
                    <span className="text-[#6B655C] block">Email / Phone</span>
                    <span className="text-[#1C1A17]">
                      {selectedKyc.email} · {selectedKyc.phone}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B655C] block">PAN</span>
                    <span className="font-mono text-[#1C1A17]">{selectedKyc.panNumber}</span>
                  </div>
                  <div>
                    <span className="text-[#6B655C] block">GST / Enrolment ({selectedKyc.gstType})</span>
                    <span className="font-mono text-[#1C1A17]">
                      {selectedKyc.gstinOrEnrolmentId}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#6B655C] block">Registered Address</span>
                    <span className="text-[#1C1A17]">
                      {selectedKyc.addressLine}, {selectedKyc.city}, {selectedKyc.state} —{' '}
                      {selectedKyc.pincode}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B655C] block">Bank Account</span>
                    <span className="text-[#1C1A17]">
                      {selectedKyc.bankAccountHolder} · {selectedKyc.bankName} · ••••
                      {selectedKyc.bankAccountLast4}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B655C] block">IFSC / UPI</span>
                    <span className="font-mono text-[#1C1A17]">
                      {selectedKyc.bankIfsc} {selectedKyc.upiId ? `· ${selectedKyc.upiId}` : ''}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Store Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as CreatorStatus)}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved (Live)</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Custom Commission (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step="0.5"
                  placeholder={`Default (${marketplaceSettings.defaultCommissionPercent}%)`}
                  value={editCommission}
                  onChange={(e) => setEditCommission(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm tabular-nums"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1A17] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editHandmade}
                    onChange={(e) => setEditHandmade(e.target.checked)}
                    className="accent-[#0D261F]"
                  />
                  <span>Handmade Verified Badge</span>
                </label>
              </div>
            </div>

            {editStatus === 'suspended' && (
              <div>
                <label className="block text-xs font-medium text-[#47423B] mb-1">
                  Suspension Reason (visible to creator)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={editSuspensionReason}
                  onChange={(e) => setEditSuspensionReason(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
                />
              </div>
            )}

            {selectedKyc && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-black/8">
                <div>
                  <label className="block text-xs font-medium text-[#47423B] mb-1">
                    KYC Status
                  </label>
                  <select
                    value={editKycStatus}
                    onChange={(e) =>
                      setEditKycStatus(e.target.value as 'pending' | 'verified' | 'rejected')
                    }
                    className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
                  >
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#47423B] mb-1">
                    Admin KYC Note
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={editKycNote}
                    onChange={(e) => setEditKycNote(e.target.value)}
                    placeholder="Optional note for creator"
                    className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedCreator(null)}
                className="px-5 py-2.5 border border-black/15 text-sm text-[#47423B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4 text-[#C5A059]" />
                <span>{saving ? 'Saving...' : 'Save Moderation'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AdminMarketplaceComplianceTab() {
  const {
    user,
    isAdmin,
    allProducts,
    marketplaceSettings,
    refreshMarketplaceSettings,
    showToast,
  } = useStore();

  const [commission, setCommission] = useState(
    String(marketplaceSettings.defaultCommissionPercent)
  );
  const [joiningFee, setJoiningFee] = useState(String(marketplaceSettings.joiningFeeINR));
  const [listingFee, setListingFee] = useState(String(marketplaceSettings.listingFeeINR));
  const [officerName, setOfficerName] = useState(marketplaceSettings.grievanceOfficerName);
  const [officerEmail, setOfficerEmail] = useState(marketplaceSettings.grievanceOfficerEmail);
  const [savingSettings, setSavingSettings] = useState(false);

  const [grievances, setGrievances] = useState<GrievanceTicket[]>([]);
  const [activeTicket, setActiveTicket] = useState<GrievanceTicket | null>(null);
  const [ticketStatus, setTicketStatus] = useState<GrievanceTicket['status']>('in_review');
  const [ticketReply, setTicketReply] = useState('');
  const [savingTicket, setSavingTicket] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    setCommission(String(marketplaceSettings.defaultCommissionPercent));
    setJoiningFee(String(marketplaceSettings.joiningFeeINR));
    setListingFee(String(marketplaceSettings.listingFeeINR));
    setOfficerName(marketplaceSettings.grievanceOfficerName);
    setOfficerEmail(marketplaceSettings.grievanceOfficerEmail);
  }, [marketplaceSettings]);

  useEffect(() => {
    if (!isAdmin) return;
    const gq = query(collection(db, 'grievances'), orderBy('createdAt', 'desc'), limit(50));
    const unsubG = onSnapshot(
      gq,
      (snap) => {
        setGrievances(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GrievanceTicket, 'id'>),
          }))
        );
      },
      () => setGrievances([])
    );

    const lq = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(30));
    const unsubL = onSnapshot(
      lq,
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AuditLogEntry, 'id'>),
          }))
        );
      },
      () => setAuditLogs([])
    );

    return () => {
      unsubG();
      unsubL();
    };
  }, [isAdmin]);

  const pendingProducts = allProducts.filter(
    (p) => !p.isLocalSeed && p.approvalStatus === 'pending'
  );

  const handleModerateProduct = async (product: Product, nextStatus: 'approved' | 'rejected') => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'products', product.id), {
        approvalStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        action: `product_${nextStatus}`,
        targetType: 'product',
        targetId: product.id,
        summary: `${nextStatus === 'approved' ? 'Approved' : 'Rejected'} creator listing "${product.title}"`,
      });
      showToast(
        `"${product.title}" marked as ${nextStatus}.`,
        nextStatus === 'approved' ? 'success' : 'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const commNum = Math.max(0, Math.min(40, Number(commission) || 0));
    const joinNum = Math.max(0, Number(joiningFee) || 0);
    const listNum = Math.max(0, Number(listingFee) || 0);
    setSavingSettings(true);
    try {
      await setDoc(doc(db, 'marketplaceSettings', 'config'), {
        defaultCommissionPercent: commNum,
        joiningFeeINR: joinNum,
        listingFeeINR: listNum,
        grievanceOfficerName: officerName.trim().slice(0, 120) || 'Vrindart Grievance Desk',
        grievanceOfficerEmail: officerEmail.trim().slice(0, 160) || 'support@vrindart.in',
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        action: 'settings_updated',
        targetType: 'settings',
        targetId: 'config',
        summary: `Updated marketplace config: commission=${commNum}%, joining=₹${joinNum}, listing=₹${listNum}`,
      });
      await refreshMarketplaceSettings();
      showToast('Marketplace settings saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'marketplaceSettings/config');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !user) return;
    setSavingTicket(true);
    try {
      await updateDoc(doc(db, 'grievances', activeTicket.id), {
        status: ticketStatus,
        adminResponse: ticketReply.trim().slice(0, 1500),
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        action: `grievance_${ticketStatus}`,
        targetType: 'grievance',
        targetId: activeTicket.id,
        summary: `Updated grievance "${activeTicket.subject}" to ${ticketStatus}`,
      });
      showToast('Updated grievance ticket.', 'success');
      setActiveTicket(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `grievances/${activeTicket.id}`);
    } finally {
      setSavingTicket(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pending Creator Products Queue */}
      <div className="bg-white border border-black/8">
        <div className="px-6 py-5 border-b border-black/8">
          <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
            Pending Creator Product Approvals ({pendingProducts.length})
          </h2>
          <p className="text-xs text-[#6B655C] mt-0.5">
            New listings from approved creators wait here before appearing publicly.
          </p>
        </div>
        {pendingProducts.length === 0 ? (
          <p className="px-6 py-10 text-sm text-[#6B655C] text-center">
            All creator product submissions are up to date.
          </p>
        ) : (
          <div className="divide-y divide-black/8">
            {pendingProducts.map((p) => (
              <div key={p.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src={p.imageUrl}
                    alt={p.title}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-cover bg-[#F2ECE1] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-[#1C1A17] truncate">{p.title}</p>
                    <p className="text-xs text-[#6B655C] truncate">
                      {p.creatorStoreName || 'Creator'} · {p.category} ·{' '}
                      <span className="tabular-nums font-semibold text-[#1C1A17]">
                        {formatINR(p.price)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleModerateProduct(p, 'approved')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerateProduct(p, 'rejected')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#8C2F2F]/40 text-[#8C2F2F] text-xs font-medium hover:bg-[#FDF2F2]"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Commission & Grievance Officer Config */}
      <form onSubmit={handleSaveSettings} className="bg-white border border-black/8 p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-black/8 pb-3">
          <Scale className="w-4 h-4 text-[#C5A059]" />
          <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
            Marketplace Commission &amp; Grievance Desk Settings
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Default Commission (%)
            </label>
            <input
              type="number"
              min={0}
              max={40}
              step="0.5"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Joining Fee (₹)
            </label>
            <input
              type="number"
              min={0}
              value={joiningFee}
              onChange={(e) => setJoiningFee(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Listing Fee (₹)
            </label>
            <input
              type="number"
              min={0}
              value={listingFee}
              onChange={(e) => setListingFee(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm tabular-nums"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Grievance Officer / Desk Name
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={officerName}
              onChange={(e) => setOfficerName(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#47423B] mb-1">
              Grievance Contact Email
            </label>
            <input
              type="email"
              required
              maxLength={160}
              value={officerEmail}
              onChange={(e) => setOfficerEmail(e.target.value)}
              className="w-full px-3 py-2 bg-[#FAF7F2] border border-black/14 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="px-6 py-2.5 bg-[#0D261F] text-[#FAF7F2] text-sm font-medium disabled:opacity-40"
          >
            {savingSettings ? 'Saving...' : 'Save Marketplace Settings'}
          </button>
        </div>
      </form>

      {/* Grievance Tickets Queue */}
      <div className="bg-white border border-black/8">
        <div className="px-6 py-5 border-b border-black/8">
          <h2 className="font-serif text-xl font-medium text-[#1C1A17]">
            Grievance Redressal Queue ({grievances.length})
          </h2>
        </div>
        {grievances.length === 0 ? (
          <p className="px-6 py-10 text-sm text-[#6B655C] text-center">
            No grievance tickets logged.
          </p>
        ) : (
          <div className="divide-y divide-black/8">
            {grievances.map((t) => (
              <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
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
                    <span className="text-[#6B655C]">{t.category}</span>
                    <span className="text-[#6B655C]">{formatTimestamp(t.createdAt)}</span>
                  </div>
                  <p className="text-sm font-medium text-[#1C1A17]">{t.subject}</p>
                  <p className="text-[#47423B] leading-relaxed">{t.message}</p>
                  <p className="text-[#6B655C]">
                    From: {t.submitterName} ({t.submitterEmail})
                    {t.orderId ? ` · Order: ${t.orderId}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTicket(t);
                    setTicketStatus(t.status);
                    setTicketReply(t.adminResponse || '');
                  }}
                  className="px-4 py-2 border border-black/15 text-xs font-medium text-[#0D261F] hover:bg-[#F2ECE1] shrink-0 self-start"
                >
                  Respond
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Log Trail */}
      <div className="bg-white border border-black/8">
        <div className="px-6 py-4 border-b border-black/8">
          <h2 className="font-serif text-lg font-medium text-[#1C1A17]">
            Immutable Admin Audit Log (Recent {auditLogs.length})
          </h2>
        </div>
        {auditLogs.length === 0 ? (
          <p className="px-6 py-8 text-xs text-[#6B655C] text-center">
            Moderation actions, commission updates, and ticket responses appear here automatically.
          </p>
        ) : (
          <div className="divide-y divide-black/6 max-h-72 overflow-y-auto">
            {auditLogs.map((log) => (
              <div key={log.id} className="px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#1C1A17]">{log.summary}</span>
                <span className="text-[#6B655C]">
                  {log.actorEmail} · {formatTimestamp(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* External Integration & Approval Roadmap */}
      <div className="bg-[#FAF7F2] border border-[#C5A059]/45 p-5 space-y-2 text-xs text-[#47423B]">
        <p className="font-semibold text-[#1C1A17] uppercase tracking-[0.12em]">
          Phase 6–7+ Launch Checklist (Requires Owner Approval &amp; API Accounts)
        </p>
        <ul className="list-disc list-inside space-y-1 leading-relaxed">
          <li>Razorpay Route linked accounts, split-settlement webhooks, and automated TCS deductions.</li>
          <li>Shiprocket / Delhivery API shipping label generation &amp; webhook tracking sync.</li>
          <li>Firebase Phone OTP sign-in, Cloud Functions, Firebase App Check, Admin 2FA, and scheduled Firestore backups.</li>
          <li>Formal CA &amp; lawyer sign-off on GST TCS, unregistered seller enrolment rules, Legal Metrology labels, and DPDP notices.</li>
        </ul>
      </div>

      {activeTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setActiveTicket(null)}
            className="fixed inset-0 bg-[#0D261F]/55 backdrop-blur-[2px]"
          />
          <form
            onSubmit={handleSaveTicket}
            className="relative z-10 w-full max-w-md bg-[#FAF7F2] border border-black/12 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between pb-2 border-b border-black/10">
              <h3 className="font-serif text-xl text-[#1C1A17]">Respond to Grievance</h3>
              <button
                type="button"
                onClick={() => setActiveTicket(null)}
                aria-label="Close modal"
                className="p-1 text-[#5C574F]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">Status</label>
              <select
                value={ticketStatus}
                onChange={(e) => setTicketStatus(e.target.value as GrievanceTicket['status'])}
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
              >
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#47423B] mb-1">
                Official Response
              </label>
              <textarea
                rows={4}
                maxLength={1500}
                value={ticketReply}
                onChange={(e) => setTicketReply(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-black/14 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveTicket(null)}
                className="px-4 py-2 border border-black/15 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTicket}
                className="px-5 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium disabled:opacity-40"
              >
                {savingTicket ? 'Saving...' : 'Save Response'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
