import crypto from 'node:crypto';
import {
  applyStrictCors,
  computeVerifiedTotalINR,
  getRazorpayCredentials,
  verifyFirebaseRequest,
  verifyTurnstileRequest,
} from './_security.js';

export default async function handler(req, res) {
  if (!applyStrictCors(req, res, 'POST, OPTIONS')) return;
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const authUser = await verifyFirebaseRequest(req, res);
  if (!authUser) return;

  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    return res.status(500).json({ error: 'Razorpay environment variables are not configured.' });
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Invalid request payload.' });
  }

  const turnstileCheck = await verifyTurnstileRequest(req, req.body.turnstileToken);
  if (!turnstileCheck.ok) {
    return res.status(403).json({ error: turnstileCheck.error });
  }

  let subtotalINR = 0;
  let shippingINR = 0;
  let shippingMethod = 'india_post';
  let totalINR = 0;
  try {
    const computed = await computeVerifiedTotalINR(req.body.items, req.body.shippingMethod);
    subtotalINR = computed.subtotalINR;
    shippingINR = computed.shippingINR;
    shippingMethod = computed.shippingMethod;
    totalINR = computed.totalINR;
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Catalog verification failed.' });
  }

  const amountPaise = Math.round(totalINR * 100);
  const authString = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const receipt = `vrd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authString}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        uid: authUser.uid,
        store: 'vrindart.in',
        origin: 'Muzaffarnagar, Uttar Pradesh',
        shippingMethod,
        shippingINR: String(shippingINR),
      },
    }),
  });

  if (!rzpResp.ok) {
    console.error(`Razorpay order creation rejected with HTTP ${rzpResp.status}`);
    return res.status(502).json({
      error: 'Payment gateway order creation failed. Please verify payment gateway configuration or try again.',
    });
  }

  const order = await rzpResp.json();
  return res.status(200).json({
    mode: 'razorpay',
    orderId: order.id,
    amount: order.amount,
    amountINR: totalINR,
    subtotalINR,
    shippingINR,
    shippingMethod,
    currency: order.currency,
    keyId,
  });
}
