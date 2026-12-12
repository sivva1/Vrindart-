import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Loader2, MapPin, Truck } from 'lucide-react';
import {
  lookupIndianPincode,
  lookupIndianPincodeLive,
  type PincodeLookupResult,
} from '../lib/pincode';
import type { ShippingMethod } from '../types';
import { IndiaPostLogo, IndiaPostPickupNotice } from './DeliveryBadges';

const QUICK_PINS = [
  { pin: '251001', label: 'Muzaffarnagar' },
  { pin: '110001', label: 'Delhi' },
  { pin: '400001', label: 'Mumbai' },
  { pin: '560001', label: 'Bengaluru' },
];

export function DeliveryEstimator({ initialPincode }: { initialPincode?: string }) {
  const [pinInput, setPinInput] = useState(initialPincode || '');
  const [selectedCarrier, setSelectedCarrier] = useState<ShippingMethod>('india_post');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PincodeLookupResult | null>(() =>
    initialPincode ? lookupIndianPincode(initialPincode) : null
  );

  const runLookup = async (rawPin: string) => {
    const cleaned = rawPin.replace(/\D/g, '').slice(0, 6);
    setPinInput(cleaned);
    if (cleaned.length !== 6) {
      setResult(lookupIndianPincode(cleaned));
      return;
    }

    setLoading(true);
    const live = await lookupIndianPincodeLive(cleaned);
    setResult(live);
    setSelectedBranch(live.postOffices?.[0]?.name || '');
    setLoading(false);
  };

  useEffect(() => {
    if (initialPincode && initialPincode.length === 6 && !result?.postOffices?.length) {
      void runLookup(initialPincode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPincode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(pinInput);
  };

  const activeEstimate = result?.estimates?.[selectedCarrier];

  return (
    <div className="bg-white border border-black/10 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1C1A17]">
          <MapPin className="w-3.5 h-3.5 text-[#C5A059]" />
          <span>Interactive Delivery & Post Office Checker</span>
        </div>
        <IndiaPostLogo compact />
      </div>

      {/* Carrier Comparison Tabs */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <button
          type="button"
          onClick={() => setSelectedCarrier('india_post')}
          className={`flex items-center justify-between px-3 py-2 border transition-colors ${
            selectedCarrier === 'india_post'
              ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
              : 'bg-[#FAF7F2] text-[#47423B] border-black/10 hover:border-[#0D261F]'
          }`}
        >
          <span className="font-medium">India Post</span>
          <span className="tabular-nums font-semibold">₹80</span>
        </button>
        <button
          type="button"
          onClick={() => setSelectedCarrier('express_courier')}
          className={`flex items-center justify-between px-3 py-2 border transition-colors ${
            selectedCarrier === 'express_courier'
              ? 'bg-[#0D261F] text-[#FAF7F2] border-[#0D261F]'
              : 'bg-[#FAF7F2] text-[#47423B] border-black/10 hover:border-[#0D261F]'
          }`}
        >
          <span className="font-medium">Other Courier</span>
          <span className="tabular-nums font-semibold">₹120</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={pinInput}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 6);
            setPinInput(next);
            if (next.length === 6) {
              void runLookup(next);
            }
          }}
          placeholder="Enter 6-digit PIN (e.g. 251001)"
          aria-label="Enter delivery PIN code"
          className="flex-1 px-3 py-2 bg-[#FAF7F2] border border-black/14 text-xs text-[#1C1A17] focus:outline-none focus:border-[#0D261F] tabular-nums"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0D261F] text-[#FAF7F2] text-xs font-medium hover:bg-[#163B30] disabled:opacity-60 transition-colors shrink-0"
        >
          {loading && <Loader2 className="w-3 h-3 animate-spin" />}
          <span>{loading ? 'Checking' : 'Check PIN'}</span>
        </button>
      </form>

      {/* Quick Test PIN Presets */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="text-[#6B655C]">Quick check:</span>
        {QUICK_PINS.map((preset) => (
          <button
            key={preset.pin}
            type="button"
            onClick={() => void runLookup(preset.pin)}
            className={`px-2 py-0.5 border transition-colors ${
              pinInput === preset.pin
                ? 'bg-[#F2ECE1] border-[#0D261F] text-[#0D261F] font-medium'
                : 'bg-[#FAF7F2] border-black/10 text-[#5C574F] hover:border-black/30'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {result && (
        result.valid ? (
          <div className="space-y-2.5 bg-[#F2ECE1]/65 border border-black/8 p-3 text-xs">
            <div className="flex items-start gap-2 text-[#0D261F]">
              <CheckCircle2 className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#1C1A17]">
                    {result.zoneLabel} ({result.pincode})
                  </p>
                  <span className="text-[11px] font-medium text-[#0D261F] tabular-nums">
                    {activeEstimate?.etaLabel || result.etaLabel}
                  </span>
                </div>

                {activeEstimate && (
                  <p className="flex items-center gap-1.5 text-[#47423B]">
                    <CalendarClock className="w-3.5 h-3.5 text-[#8E6F36] shrink-0" />
                    <span>
                      Est. Delivery: <strong className="text-[#1C1A17]">{activeEstimate.dateWindow}</strong>{' '}
                      (includes 1–2 days studio packing)
                    </span>
                  </p>
                )}

                <p className="flex items-center gap-1.5 text-[11px] text-[#5C574F]">
                  <Truck className="w-3 h-3 text-[#C5A059] shrink-0" />
                  <span>
                    {selectedCarrier === 'india_post'
                      ? 'Dispatched via India Post Registered Parcel (₹80) from Muzaffarnagar (251001).'
                      : 'Dispatched via Other / Express Courier (₹120) from Muzaffarnagar (251001).'}
                  </span>
                </p>
              </div>
            </div>

            {result.postOffices && result.postOffices.length > 0 && (
              <div className="pt-2 border-t border-black/8 space-y-1">
                <label
                  htmlFor="po-branch-select"
                  className="block text-[11px] font-medium text-[#47423B]"
                >
                  Nearest Post Office Branches ({result.postOffices.length} found):
                </label>
                <select
                  id="po-branch-select"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-black/14 text-xs text-[#1C1A17] focus:outline-none focus:border-[#0D261F]"
                >
                  {result.postOffices.map((po, i) => (
                    <option key={`${po.name}-${i}`} value={po.name}>
                      {po.name} ({po.branchType || 'Post Office'}) — {po.deliveryStatus || 'Serviceable'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedCarrier === 'india_post' && <IndiaPostPickupNotice compact />}
          </div>
        ) : pinInput.length === 6 ? (
          <p className="text-xs text-[#8C2F2F] bg-[#8C2F2F]/5 border border-[#8C2F2F]/20 p-2.5">
            {result.error || 'Please enter a valid 6-digit Indian PIN code (e.g. 110001, 251001, 400001).'}
          </p>
        ) : null
      )}
    </div>
  );
}
