import type { ShippingMethod } from '../types';

export interface PostOfficeBranch {
  name: string;
  branchType: string;
  deliveryStatus: string;
  district: string;
  division: string;
  state: string;
}

export interface ShippingMethodEstimate {
  rateINR: number;
  etaLabel: string;
  dateWindow: string;
}

export interface PincodeLookupResult {
  valid: boolean;
  pincode: string;
  state: string;
  district?: string;
  cityHint?: string;
  etaLabel: string;
  zoneLabel: string;
  source?: 'india_post_api' | 'zone_estimate';
  postOffices?: PostOfficeBranch[];
  estimates?: Record<ShippingMethod, ShippingMethodEstimate>;
  error?: string;
}

const CITY_PREFIX_MAP: Record<
  string,
  { city: string; state: string; indiaPost: [number, number]; courier: [number, number] }
> = {
  '251': { city: 'Muzaffarnagar', state: 'Uttar Pradesh', indiaPost: [3, 5], courier: [2, 4] },
  '250': { city: 'Meerut', state: 'Uttar Pradesh', indiaPost: [3, 5], courier: [2, 4] },
  '247': { city: 'Saharanpur', state: 'Uttar Pradesh', indiaPost: [3, 5], courier: [2, 4] },
  '244': { city: 'Moradabad', state: 'Uttar Pradesh', indiaPost: [4, 6], courier: [3, 4] },
  '201': { city: 'Noida / Ghaziabad', state: 'Uttar Pradesh', indiaPost: [4, 6], courier: [3, 4] },
  '110': { city: 'New Delhi', state: 'Delhi', indiaPost: [4, 6], courier: [3, 4] },
  '122': { city: 'Gurugram', state: 'Haryana', indiaPost: [4, 6], courier: [3, 4] },
  '121': { city: 'Faridabad', state: 'Haryana', indiaPost: [4, 6], courier: [3, 4] },
  '248': { city: 'Dehradun', state: 'Uttarakhand', indiaPost: [4, 6], courier: [3, 4] },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh', indiaPost: [5, 8], courier: [4, 6] },
  '208': { city: 'Kanpur', state: 'Uttar Pradesh', indiaPost: [5, 8], courier: [4, 6] },
  '282': { city: 'Agra', state: 'Uttar Pradesh', indiaPost: [5, 7], courier: [3, 5] },
  '281': { city: 'Mathura / Vrindavan', state: 'Uttar Pradesh', indiaPost: [5, 7], courier: [3, 5] },
  '221': { city: 'Varanasi', state: 'Uttar Pradesh', indiaPost: [6, 8], courier: [4, 6] },
  '160': { city: 'Chandigarh', state: 'Chandigarh', indiaPost: [5, 7], courier: [3, 5] },
  '141': { city: 'Ludhiana', state: 'Punjab', indiaPost: [5, 8], courier: [4, 6] },
  '302': { city: 'Jaipur', state: 'Rajasthan', indiaPost: [5, 8], courier: [4, 6] },
  '380': { city: 'Ahmedabad', state: 'Gujarat', indiaPost: [7, 10], courier: [5, 7] },
  '400': { city: 'Mumbai', state: 'Maharashtra', indiaPost: [7, 10], courier: [5, 7] },
  '411': { city: 'Pune', state: 'Maharashtra', indiaPost: [7, 10], courier: [5, 8] },
  '560': { city: 'Bengaluru', state: 'Karnataka', indiaPost: [8, 12], courier: [6, 8] },
  '500': { city: 'Hyderabad', state: 'Telangana', indiaPost: [8, 11], courier: [5, 8] },
  '600': { city: 'Chennai', state: 'Tamil Nadu', indiaPost: [8, 12], courier: [6, 9] },
  '700': { city: 'Kolkata', state: 'West Bengal', indiaPost: [7, 10], courier: [5, 8] },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh', indiaPost: [6, 8], courier: [4, 6] },
  '452': { city: 'Indore', state: 'Madhya Pradesh', indiaPost: [6, 8], courier: [4, 6] },
  '800': { city: 'Patna', state: 'Bihar', indiaPost: [7, 10], courier: [5, 8] },
};

function addBusinessDaysLabel(days: number): string {
  const date = new Date();
  let added = 0;
  while (added < days) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0) {
      added += 1;
    }
  }
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function inferStateFromTwoDigits(twoDigits: number): string {
  if (twoDigits === 11) return 'Delhi';
  if (twoDigits >= 12 && twoDigits <= 13) return 'Haryana';
  if (twoDigits >= 14 && twoDigits <= 16) return 'Punjab';
  if (twoDigits === 17) return 'Himachal Pradesh';
  if (twoDigits >= 18 && twoDigits <= 19) return 'Jammu & Kashmir';
  if (twoDigits >= 20 && twoDigits <= 28) return 'Uttar Pradesh';
  if (twoDigits >= 30 && twoDigits <= 34) return 'Rajasthan';
  if (twoDigits >= 36 && twoDigits <= 39) return 'Gujarat';
  if (twoDigits >= 40 && twoDigits <= 44) return 'Maharashtra';
  if (twoDigits >= 45 && twoDigits <= 48) return 'Madhya Pradesh';
  if (twoDigits === 49) return 'Chhattisgarh';
  if (twoDigits >= 50 && twoDigits <= 53) return 'Telangana / Andhra Pradesh';
  if (twoDigits >= 56 && twoDigits <= 59) return 'Karnataka';
  if (twoDigits >= 60 && twoDigits <= 64) return 'Tamil Nadu';
  if (twoDigits >= 67 && twoDigits <= 69) return 'Kerala';
  if (twoDigits >= 70 && twoDigits <= 74) return 'West Bengal';
  if (twoDigits >= 75 && twoDigits <= 77) return 'Odisha';
  if (twoDigits === 78) return 'Assam';
  if (twoDigits === 79) return 'North East India';
  if (twoDigits >= 80 && twoDigits <= 85) return 'Bihar / Jharkhand';
  return 'India';
}

export function lookupIndianPincode(rawPin: string): PincodeLookupResult {
  const clean = rawPin.replace(/\D/g, '').slice(0, 6);
  if (!/^[1-8]\d{5}$/.test(clean)) {
    return {
      valid: false,
      pincode: clean,
      state: '',
      etaLabel: '',
      zoneLabel: '',
    };
  }

  const prefix3 = clean.slice(0, 3);
  const cityMatch = CITY_PREFIX_MAP[prefix3];
  const twoDigits = Number(clean.slice(0, 2));
  const state = cityMatch?.state || inferStateFromTwoDigits(twoDigits);

  let ipRange: [number, number] = [7, 10];
  let crRange: [number, number] = [5, 8];
  let zoneLabel = `Pan-India · ${state}`;

  if (cityMatch) {
    ipRange = cityMatch.indiaPost;
    crRange = cityMatch.courier;
    zoneLabel = `${cityMatch.city}, ${cityMatch.state}`;
  } else if (
    twoDigits === 17 ||
    twoDigits === 18 ||
    twoDigits === 19 ||
    twoDigits === 78 ||
    twoDigits === 79 ||
    prefix3 === '682' ||
    prefix3 === '744'
  ) {
    ipRange = [10, 15];
    crRange = [8, 12];
    zoneLabel = `Hills / NE / Islands · ${state}`;
  } else if (
    (twoDigits >= 11 && twoDigits <= 16) ||
    (twoDigits >= 20 && twoDigits <= 34) ||
    (twoDigits >= 45 && twoDigits <= 48)
  ) {
    ipRange = [5, 8];
    crRange = [4, 6];
    zoneLabel = `North & Central Plains · ${state}`;
  } else if (twoDigits >= 50 && twoDigits <= 69) {
    ipRange = [8, 12];
    crRange = [6, 9];
    zoneLabel = `South India · ${state}`;
  } else {
    ipRange = [7, 10];
    crRange = [5, 8];
    zoneLabel = `West & East India · ${state}`;
  }

  const indiaPostEta = `${ipRange[0]}–${ipRange[1]} business days`;
  const courierEta = `${crRange[0]}–${crRange[1]} business days`;

  return {
    valid: true,
    pincode: clean,
    state,
    cityHint: cityMatch?.city,
    etaLabel: indiaPostEta,
    zoneLabel,
    source: 'zone_estimate',
    estimates: {
      india_post: {
        rateINR: 80,
        etaLabel: indiaPostEta,
        dateWindow: `${addBusinessDaysLabel(ipRange[0])} – ${addBusinessDaysLabel(ipRange[1])}`,
      },
      express_courier: {
        rateINR: 120,
        etaLabel: courierEta,
        dateWindow: `${addBusinessDaysLabel(crRange[0])} – ${addBusinessDaysLabel(crRange[1])}`,
      },
    },
  };
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export async function lookupIndianPincodeLive(rawPin: string): Promise<PincodeLookupResult> {
  const baseline = lookupIndianPincode(rawPin);
  if (!baseline.valid) {
    return {
      ...baseline,
      error: 'Please enter a valid 6-digit Indian PIN code (starting with 1–8).',
    };
  }

  try {
    const resp = await fetch(`${API_BASE}/api/pincode?pin=${encodeURIComponent(baseline.pincode)}`);
    const data = (await resp.json()) as PincodeLookupResult;
    if (resp.status === 404 || data.valid === false) {
      return {
        valid: false,
        pincode: baseline.pincode,
        state: '',
        etaLabel: '',
        zoneLabel: '',
        error: data.error || `PIN code ${baseline.pincode} was not found in India Post directory.`,
      };
    }
    if (!resp.ok) {
      return baseline;
    }

    const postOffices = Array.isArray(data.postOffices) ? data.postOffices : [];
    const primary = postOffices[0];
    return {
      valid: true,
      pincode: baseline.pincode,
      state: data.state || primary?.state || baseline.state,
      district: data.district || primary?.district || baseline.cityHint,
      cityHint: data.district || primary?.district || baseline.cityHint,
      etaLabel: data.estimates?.india_post?.etaLabel || baseline.etaLabel,
      zoneLabel: data.zoneLabel || baseline.zoneLabel,
      source: data.source || 'zone_estimate',
      postOffices,
      estimates: data.estimates || baseline.estimates,
    };
  } catch {
    return baseline;
  }
}
