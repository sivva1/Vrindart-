import crypto from 'node:crypto';
import {
  applyStrictCors,
  computeVerifiedTotalINR,
  getRazorpayCredentials,
  resolveShippingMethod,
  SAFE_HEX_SIG_REGEX,
  SAFE_ID_REGEX,
  SHIPPING_RATES_INR,
  verifyFirebaseRequest,
} from './_security.js';

export default async function handler(req, res) {
  if (!applyStrictCors(req, res, 'POST, OPTIONS')) return;
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const authUser = await verifyFirebaseRequest(req, res);
  if (!authUser) return;

  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    return res.status(500).json({ error: 'Razorpay credentials are not configured.' });
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ verified: false, error: 'Invalid verification payload.' });
  }

  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    items,
    shippingMethod: rawShippingMethod,
  } = req.body;
  const orderId = typeof razorpay_order_id === 'string' ? razorpay_order_id.trim() : '';
  const paymentId = typeof razorpay_payment_id === 'string' ? razorpay_payment_id.trim() : '';
  const signature = typeof razorpay_signature === 'string' ? razorpay_signature.trim() : '';

  if (
    !SAFE_ID_REGEX.test(orderId) ||
    !SAFE_ID_REGEX.test(paymentId) ||
    !SAFE_HEX_SIG_REGEX.test(signature)
  ) {
    return res.status(400).json({ verified: false, error: 'Invalid Razorpay verification fields.' });
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature.toLowerCase(), 'utf8');
  const expBuf = Buffer.from(expected.toLowerCase(), 'utf8');

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(400).json({ verified: false, error: 'Invalid payment signature.' });
  }

  let resolvedShipping;
  try {
    resolvedShipping = resolveShippingMethod(rawShippingMethod);
  } catch (err) {
    return res.status(400).json({
      verified: false,
      error: err instanceof Error ? err.message : 'Invalid checkout parameters.',
    });
  }

  let verifiedAmountINR;
  let verifiedSubtotalINR;
  let verifiedShippingINR = SHIPPING_RATES_INR[resolvedShipping];
  let verifiedShippingMethod = resolvedShipping;
  let verifiedItems;
  if (items !== undefined) {
    try {
      const computed = await computeVerifiedTotalINR(items, resolvedShipping);
      verifiedAmountINR = computed.totalINR;
      verifiedSubtotalINR = computed.subtotalINR;
      verifiedShippingINR = computed.shippingINR;
      verifiedShippingMethod = computed.shippingMethod;
      verifiedItems = computed.items;
    } catch (err) {
      return res.status(400).json({
        verified: false,
        error: err instanceof Error ? err.message : 'Catalog verification failed.',
      });
    }
  }

  const authString = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const [orderResp, paymentResp] = await Promise.all([
    fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
      headers: { Authorization: `Basic ${authString}` },
    }),
    fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Basic ${authString}` },
    }),
  ]);

  if (!orderResp.ok || !paymentResp.ok) {
    return res.status(502).json({
      verified: false,
      error: 'Unable to confirm transaction details with Razorpay gateway.',
    });
  }

  const rzpOrder = await orderResp.json();
  const rzpPayment = await paymentResp.json();

  if (
    rzpOrder.id !== orderId ||
    rzpOrder.currency !== 'INR' ||
    rzpOrder.notes?.uid !== authUser.uid ||
    (rzpOrder.notes?.shippingMethod && rzpOrder.notes.shippingMethod !== resolvedShipping) ||
    rzpPayment.order_id !== orderId ||
    rzpPayment.currency !== 'INR' ||
    rzpPayment.amount !== rzpOrder.amount ||
    (rzpPayment.status !== 'captured' && rzpPayment.status !== 'authorized')
  ) {
    return res.status(400).json({
      verified: false,
      error: 'Payment transaction details do not match your account or order.',
    });
  }

  const rzpAmountINR = Math.round(Number(rzpOrder.amount || 0) / 100);
  if (verifiedAmountINR !== undefined && rzpAmountINR !== verifiedAmountINR) {
    return res.status(400).json({
      verified: false,
      error: 'Paid amount does not match authoritative catalog pricing and delivery fee.',
    });
  }
  verifiedAmountINR = rzpAmountINR;
  if (verifiedSubtotalINR === undefined) {
    verifiedSubtotalINR = Math.max(0, rzpAmountINR - verifiedShippingINR);
  }

  return res.status(200).json({
    verified: true,
    paymentStatus: 'verified',
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    razorpaySignature: signature,
    verifiedAmountINR,
    verifiedSubtotalINR,
    verifiedShippingINR,
    verifiedShippingMethod,
    verifiedItems,
    verifiedByUid: authUser.uid,
  });
}
