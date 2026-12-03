import crypto from 'node:crypto';

const ALLOWED_ORIGINS = new Set([
  'https://vrindart.in',
  'https://www.vrindart.in',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...(process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(',').map((s) => s.trim()) : []),
]);

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      return res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return res.status(500).json({ error: 'Razorpay environment variables are not configured.' });
  }

  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0 || items.length > 25) {
    return res.status(400).json({ error: 'Cart must contain between 1 and 25 items.' });
  }

  const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
  if (!Number.isFinite(subtotal) || subtotal <= 0) {
    return res.status(400).json({ error: 'Invalid cart total.' });
  }
  const shipping = 0;
  const totalINR = subtotal + shipping;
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
      notes: { store: 'vrindart.in' },
    }),
  });

  if (!rzpResp.ok) {
    const errText = await rzpResp.text();
    return res.status(502).json({ error: `Razorpay order creation failed: ${errText}` });
  }

  const order = await rzpResp.json();
  return res.status(200).json({
    mode: 'razorpay',
    orderId: order.id,
    amount: order.amount,
    amountINR: totalINR,
    currency: order.currency,
    keyId,
  });
}
