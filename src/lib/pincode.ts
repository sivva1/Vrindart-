export interface PincodeLookupResult {
  valid: boolean;
  pincode: string;
  state: string;
  cityHint?: string;
  etaLabel: string;
  zoneLabel: string;
}

const CITY_PREFIX_MAP: Record<string, { city: string; state: string; days: string }> = {
  '251': { city: 'Muzaffarnagar', state: 'Uttar Pradesh', days: '1–2 business days' },
  '250': { city: 'Meerut', state: 'Uttar Pradesh', days: '1–2 business days' },
  '247': { city: 'Saharanpur', state: 'Uttar Pradesh', days: '1–2 business days' },
  '244': { city: 'Moradabad', state: 'Uttar Pradesh', days: '2–3 business days' },
  '201': { city: 'Noida / Ghaziabad', state: 'Uttar Pradesh', days: '2–3 business days' },
  '110': { city: 'New Delhi', state: 'Delhi', days: '2–3 business days' },
  '122': { city: 'Gurugram', state: 'Haryana', days: '2–3 business days' },
  '121': { city: 'Faridabad', state: 'Haryana', days: '2–3 business days' },
  '248': { city: 'Dehradun', state: 'Uttarakhand', days: '2–3 business days' },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh', days: '3–4 business days' },
  '208': { city: 'Kanpur', state: 'Uttar Pradesh', days: '3–4 business days' },
  '282': { city: 'Agra', state: 'Uttar Pradesh', days: '2–3 business days' },
  '281': { city: 'Mathura / Vrindavan', state: 'Uttar Pradesh', days: '2–3 business days' },
  '221': { city: 'Varanasi', state: 'Uttar Pradesh', days: '3–4 business days' },
  '160': { city: 'Chandigarh', state: 'Chandigarh', days: '2–3 business days' },
  '141': { city: 'Ludhiana', state: 'Punjab', days: '3–4 business days' },
  '302': { city: 'Jaipur', state: 'Rajasthan', days: '3–4 business days' },
  '380': { city: 'Ahmedabad', state: 'Gujarat', days: '4–5 business days' },
  '400': { city: 'Mumbai', state: 'Maharashtra', days: '4–5 business days' },
  '411': { city: 'Pune', state: 'Maharashtra', days: '4–5 business days' },
  '560': { city: 'Bengaluru', state: 'Karnataka', days: '4–5 business days' },
  '500': { city: 'Hyderabad', state: 'Telangana', days: '4–5 business days' },
  '600': { city: 'Chennai', state: 'Tamil Nadu', days: '5–6 business days' },
  '700': { city: 'Kolkata', state: 'West Bengal', days: '4–5 business days' },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh', days: '3–4 business days' },
  '452': { city: 'Indore', state: 'Madhya Pradesh', days: '3–4 business days' },
  '800': { city: 'Patna', state: 'Bihar', days: '4–5 business days' },
};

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

  let etaLabel = '5–7 business days';
  let zoneLabel = 'Pan-India Insured Dispatch';

  if (cityMatch) {
    etaLabel = cityMatch.days;
    zoneLabel = `${cityMatch.city}, ${cityMatch.state}`;
  } else if (twoDigits >= 11 && twoDigits <= 28) {
    etaLabel = '2–4 business days';
    zoneLabel = `North India · ${state}`;
  } else if (twoDigits >= 30 && twoDigits <= 49) {
    etaLabel = '4–5 business days';
    zoneLabel = `West & Central · ${state}`;
  } else if (twoDigits >= 50 && twoDigits <= 85) {
    etaLabel = '4–6 business days';
    zoneLabel = `Express Parcel · ${state}`;
  }

  return {
    valid: true,
    pincode: clean,
    state,
    cityHint: cityMatch?.city,
    etaLabel,
    zoneLabel,
  };
}
