import crypto from 'node:crypto';
import { applyStrictCors, getRazorpayCredentials, verifyFirebaseRequest } from './_security.js';

export default async function handler(req, res) {
  if (!applyStrictCors(req, res, 'POST, OPTIONS')) return;
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const authUser = await verifyFirebaseRequest(req, res);
  if (!authUser) return;

  const { keySecret } = getRazorpayCredentials();
  if (!keySecret) {
    return res.status(500).json({ error: 'RAZORPAY_KEY_SECRET is not configured.' });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing Razorpay verification fields.' });
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  const sigBuf = Buffer.from(String(razorpay_signature), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(400).json({ verified: false, error: 'Invalid payment signature.' });
  }

  return res.status(200).json({
    verified: true,
    paymentStatus: 'verified',
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
    verifiedByUid: authUser.uid,
  });
}
