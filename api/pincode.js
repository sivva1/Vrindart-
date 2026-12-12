import { applyStrictCors } from './_security.js';

const pincodeCache = new Map();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function addBusinessDaysLabel(days) {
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

function inferZoneFromPin(pin) {
  const prefix3 = pin.slice(0, 3);
  const twoDigits = Number(pin.slice(0, 2));

  if (prefix3 === '251' || prefix3 === '250' || prefix3 === '247') {
    return {
      zoneLabel: 'Muzaffarnagar Studio & Adjacent Western UP',
      indiaPost: { minDays: 3, maxDays: 5, label: '3–5 business days' },
      courier: { minDays: 2, maxDays: 4, label: '2–4 business days' },
    };
  }
  if (['110', '201', '121', '122', '244', '248', '249', '246'].includes(prefix3)) {
    return {
      zoneLabel: 'Delhi NCR & Upper Ganga Belt',
      indiaPost: { minDays: 4, maxDays: 6, label: '4–6 business days' },
      courier: { minDays: 3, maxDays: 4, label: '3–4 business days' },
    };
  }
  if (
    twoDigits === 17 ||
    twoDigits === 18 ||
    twoDigits === 19 ||
    twoDigits === 78 ||
    twoDigits === 79 ||
    prefix3 === '682' ||
    prefix3 === '744'
  ) {
    return {
      zoneLabel: 'Himalayan, North-East & Island Circle',
      indiaPost: { minDays: 10, maxDays: 15, label: '10–15 business days' },
      courier: { minDays: 8, maxDays: 12, label: '8–12 business days' },
    };
  }
  if ((twoDigits >= 11 && twoDigits <= 16) || (twoDigits >= 20 && twoDigits <= 34) || (twoDigits >= 45 && twoDigits <= 48)) {
    return {
      zoneLabel: 'North & Central India Plains',
      indiaPost: { minDays: 5, maxDays: 8, label: '5–8 business days' },
      courier: { minDays: 4, maxDays: 6, label: '4–6 business days' },
    };
  }
  if (twoDigits >= 50 && twoDigits <= 69) {
    return {
      zoneLabel: 'South India Postal Circle',
      indiaPost: { minDays: 8, maxDays: 12, label: '8–12 business days' },
      courier: { minDays: 6, maxDays: 9, label: '6–9 business days' },
    };
  }
  return {
    zoneLabel: 'West & East India Postal Circle',
    indiaPost: { minDays: 7, maxDays: 10, label: '7–10 business days' },
    courier: { minDays: 5, maxDays: 8, label: '5–8 business days' },
  };
}

export default async function handler(req, res) {
  if (!applyStrictCors(req, res, 'GET, OPTIONS')) return;
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });

  const rawPin = typeof req.query?.pin === 'string' ? req.query.pin.replace(/\D/g, '').slice(0, 6) : '';
  if (!/^[1-8]\d{5}$/.test(rawPin)) {
    return res.status(400).json({
      valid: false,
      error: 'Please enter a valid 6-digit Indian PIN code (starting with 1–8).',
    });
  }

  const now = Date.now();
  const cached = pincodeCache.get(rawPin);
  if (cached && cached.expiresAt > now) {
    return res.status(200).json(cached.data);
  }

  const zone = inferZoneFromPin(rawPin);
  let postOffices = [];
  let district = '';
  let state = '';
  let source = 'zone_estimate';
  let foundInPostalDir = true;

  try {
    const resp = await fetch(`https://api.postalpincode.in/pincode/${rawPin}`, {
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json' },
    });
    if (resp.ok) {
      const json = await resp.json();
      const first = Array.isArray(json) ? json[0] : null;
      if (first?.Status === 'Success' && Array.isArray(first.PostOffice) && first.PostOffice.length > 0) {
        source = 'india_post_api';
        postOffices = first.PostOffice.slice(0, 12).map((po) => ({
          name: String(po.Name || '').slice(0, 80),
          branchType: String(po.BranchType || '').slice(0, 40),
          deliveryStatus: String(po.DeliveryStatus || '').slice(0, 30),
          district: String(po.District || '').slice(0, 80),
          division: String(po.Division || '').slice(0, 80),
          state: String(po.State || '').slice(0, 80),
        }));
        district = postOffices[0].district;
        state = postOffices[0].state;
      } else if (first?.Status === 'Error') {
        foundInPostalDir = false;
        source = 'india_post_api';
      }
    }
  } catch {
    // Graceful zone fallback if external postal API is slow or unreachable
  }

  const payload = {
    valid: foundInPostalDir,
    pincode: rawPin,
    source,
    district,
    state,
    zoneLabel: district && state ? `${district}, ${state}` : zone.zoneLabel,
    postOffices,
    estimates: {
      india_post: {
        rateINR: 80,
        etaLabel: zone.indiaPost.label,
        dateWindow: `${addBusinessDaysLabel(zone.indiaPost.minDays)} – ${addBusinessDaysLabel(zone.indiaPost.maxDays)}`,
      },
      express_courier: {
        rateINR: 120,
        etaLabel: zone.courier.label,
        dateWindow: `${addBusinessDaysLabel(zone.courier.minDays)} – ${addBusinessDaysLabel(zone.courier.maxDays)}`,
      },
    },
    ...(foundInPostalDir
      ? {}
      : { error: `PIN code ${rawPin} was not found in the India Post directory. Please check the digits.` }),
  };

  if (pincodeCache.size >= 1000) {
    const oldest = pincodeCache.keys().next().value;
    if (oldest) pincodeCache.delete(oldest);
  }
  if (foundInPostalDir) {
    pincodeCache.set(rawPin, { data: payload, expiresAt: now + CACHE_TTL_MS });
  }

  return res.status(foundInPostalDir ? 200 : 404).json(payload);
}
