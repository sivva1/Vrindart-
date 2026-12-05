import crypto from 'node:crypto';
import {
  applyStrictCors,
  fetchAuthoritativeProduct,
  getRazorpayCredentials,
  isFirestoreCatalogEmpty,
  SEED_CATALOG_FALLBACK,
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
    return res.status(500).json({ error: 'Razorpay environment variables are not configured.' });
  }

  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0 || items.length > 25) {
    return res.status(400).json({ error: 'Cart must contain between 1 and 25 items.' });
  }

  let emptyCatalogChecked = null;
  let subtotal = 0;

  try {
    for (const item of items) {
      const productId = typeof item?.productId === 'string' ? item.productId.trim() : '';
      const title = typeof item?.title === 'string' ? item.title.trim() : 'Product';
      const qty = Number(item?.qty);
      if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
        return res.status(400).json({ error: 'Invalid product identifier.' });
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
        return res.status(400).json({ error: 'Invalid item quantity.' });
      }

      let catalogItem = await fetchAuthoritativeProduct(productId);
      if (!catalogItem) {
        if (emptyCatalogChecked === null) {
          emptyCatalogChecked = await isFirestoreCatalogEmpty();
        }
        if (emptyCatalogChecked && SEED_CATALOG_FALLBACK[productId]) {
          catalogItem = SEED_CATALOG_FALLBACK[productId];
        } else {
          return res.status(400).json({ error: `Product "${title}" is not published in Firestore.` });
        }
      }

      if (catalogItem.stock <= 0 || qty > catalogItem.stock) {
        return res.status(400).json({ error: `"${title}" is out of stock or exceeds available units.` });
      }
      subtotal += catalogItem.price * qty;
    }
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Catalog verification failed.' });
  }

  if (!Number.isFinite(subtotal) || subtotal <= 0) {
    return res.status(400).json({ error: 'Invalid cart total.' });
  }

  const totalINR = subtotal;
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
      },
    }),
  });

  if (!rzpResp.ok) {
    const errText = await rzpResp.text();
    const keyHint = `${keyId.slice(0, 14)}... (len ${keyId.length})`;
    const secretHint = keySecret.startsWith('rzp_')
      ? 'RAZORPAY_KEY_SECRET appears to contain a Key ID (starts with rzp_) instead of the Secret'
      : `secret len ${keySecret.length}`;
    return res.status(502).json({
      error: `Razorpay order creation failed [${keyHint}, ${secretHint}]: ${errText}`,
    });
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
