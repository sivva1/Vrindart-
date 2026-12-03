import { applyStrictCors, getRazorpayCredentials } from './_security.js';

export default function handler(req, res) {
  if (!applyStrictCors(req, res, 'GET, OPTIONS')) return;
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });

  const { keyId, keySecret } = getRazorpayCredentials();
  return res.status(200).json({
    brandDomain: 'vrindart.in',
    atelierLocation: 'Muzaffarnagar, Uttar Pradesh',
    razorpayKeyId: keyId || null,
    razorpayConfigured: Boolean(keyId && keySecret),
    razorpayMode: keyId?.startsWith('rzp_live_') ? 'live' : keyId ? 'test' : 'sandbox',
    currency: 'INR',
    freeShippingThresholdINR: 0,
  });
}
