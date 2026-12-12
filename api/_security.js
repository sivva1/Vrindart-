import crypto from 'node:crypto';

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'ageless-keyword-v4cnq';
const FIREBASE_DATABASE_ID =
  process.env.FIREBASE_DATABASE_ID || 'ai-studio-203e84fb-1a9f-4757-9e79-51a55c3a5d7e';

export const SEED_CATALOG_FALLBACK = {
  'white-cement-ganesh-lakshmi-set': { price: 1299, stock: 24 },
  'white-cement-baby-ganesha-idol': { price: 699, stock: 30 },
  'raw-white-cement-lakshmi-idol': { price: 549, stock: 18 },
  'white-cement-mother-calf-elephants': { price: 1499, stock: 12 },
  'white-cement-royal-elephant-zari': { price: 899, stock: 15 },
  'festive-altar-ganesh-lakshmi-trio': { price: 1399, stock: 10 },
  'padma-hammered-brass-urli': { price: 16500, stock: 9 },
  'kamal-sarovar-pichwai-edition': { price: 42000, stock: 4 },
};

const ALLOWED_ORIGINS = new Set([
  'https://vrindart.in',
  'https://www.vrindart.in',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...(process.env.ALLOWED_ORIGIN
    ? process.env.ALLOWED_ORIGIN.split(',')
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    : []),
]);

let certCache = null;

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{4,120}$/;
export const SAFE_HEX_SIG_REGEX = /^[a-fA-F0-9]{32,200}$/;

export function applyStrictCors(req, res, methods = 'POST, OPTIONS') {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('CDN-Cache-Control', 'no-store');

  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();

  if (origin) {
    const normalized = origin.replace(/\/+$/, '');
    let originHost = '';
    try {
      originHost = new URL(normalized).host;
    } catch {
      originHost = '';
    }
    const isSameHost = Boolean(hostHeader && originHost === hostHeader);

    if (!ALLOWED_ORIGINS.has(normalized) && !isSameHost) {
      res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
      return false;
    }
    res.setHeader('Access-Control-Allow-Origin', normalized);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', methods);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  return true;
}

function base64UrlDecode(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

async function fetchGooglePublicCerts() {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase signing certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/);
  const maxAgeMs = match ? Number(match[1]) * 1000 : 3600 * 1000;
  const certs = await resp.json();
  certCache = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

export async function verifyFirebaseRequest(req, res) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    res.status(401).json({ error: 'Malformed authentication token.' });
    return null;
  }

  try {
    const [headerB64, payloadB64, signatureB64] = parts;
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));

    if (header.alg !== 'RS256' || !header.kid) {
      throw new Error('Unsupported token signature algorithm.');
    }

    const certs = await fetchGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) {
      throw new Error('Unrecognized token signing key.');
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    if (!verifier.verify(certPem, base64UrlDecode(signatureB64))) {
      throw new Error('Invalid token signature.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) {
      throw new Error('Token audience mismatch.');
    }
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
      throw new Error('Token issuer mismatch.');
    }
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      throw new Error('Authentication token expired.');
    }
    if (!payload.email_verified) {
      res.status(403).json({ error: 'Verified email required before placing an order.' });
      return null;
    }

    return { uid: payload.sub, email: payload.email || '' };
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Authentication failed.' });
    return null;
  }
}

export async function fetchAuthoritativeProduct(productId) {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/products/${encodeURIComponent(
    productId
  )}`;
  const resp = await fetch(url);
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error('Unable to verify product price from Firestore.');
  }
  const doc = await resp.json();
  const priceField = doc.fields?.price;
  const stockField = doc.fields?.stock;
  const titleField = doc.fields?.title;
  const price =
    typeof priceField?.doubleValue === 'number'
      ? priceField.doubleValue
      : Number(priceField?.integerValue);
  const stock =
    typeof stockField?.doubleValue === 'number'
      ? stockField.doubleValue
      : Number(stockField?.integerValue);
  const title = typeof titleField?.stringValue === 'string' ? titleField.stringValue : undefined;
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(stock) || stock < 0) {
    throw new Error('Invalid product pricing metadata.');
  }
  return { price: Math.round(price), stock, title };
}

export async function isFirestoreCatalogEmpty() {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/products?pageSize=1`;
  const resp = await fetch(url);
  if (!resp.ok) return false;
  const data = await resp.json();
  return !Array.isArray(data.documents) || data.documents.length === 0;
}

export const SHIPPING_RATES_INR = {
  india_post: 80,
  express_courier: 120,
};

export function resolveShippingMethod(raw) {
  if (raw === 'india_post' || raw === 'express_courier') {
    return raw;
  }
  throw new Error('Please select a valid delivery method (India Post ₹80 or Other Courier ₹120).');
}

export async function computeVerifiedTotalINR(items, shippingMethodRaw) {
  const shippingMethod = resolveShippingMethod(shippingMethodRaw);

  if (!Array.isArray(items) || items.length === 0 || items.length > 25) {
    throw new Error('Cart must contain between 1 and 25 items.');
  }

  let emptyCatalogChecked = null;
  const aggregatedQty = new Map();
  const productCache = new Map();
  const sanitized = [];

  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Invalid cart item entry.');
    }
    const productId = typeof item.productId === 'string' ? item.productId.trim() : '';
    const clientTitle = typeof item.title === 'string' ? item.title.trim() : 'Product';
    const qty = Number(item.qty);

    if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
      throw new Error('Invalid product identifier.');
    }
    if (!clientTitle || clientTitle.length > 140) {
      throw new Error('Invalid product title.');
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new Error('Invalid item quantity.');
    }

    let catalogItem = productCache.get(productId) || null;
    if (!catalogItem) {
      catalogItem = await fetchAuthoritativeProduct(productId);
      if (!catalogItem) {
        if (emptyCatalogChecked === null) {
          emptyCatalogChecked = await isFirestoreCatalogEmpty();
        }
        if (emptyCatalogChecked && SEED_CATALOG_FALLBACK[productId]) {
          catalogItem = SEED_CATALOG_FALLBACK[productId];
        } else {
          throw new Error(`Product "${clientTitle}" is not published in Firestore.`);
        }
      }
      productCache.set(productId, catalogItem);
    }

    const totalQtyForProduct = (aggregatedQty.get(productId) || 0) + qty;
    aggregatedQty.set(productId, totalQtyForProduct);

    if (catalogItem.stock <= 0 || totalQtyForProduct > catalogItem.stock || totalQtyForProduct > 99) {
      throw new Error(
        `"${catalogItem.title || clientTitle}" is out of stock or exceeds available units.`
      );
    }

    sanitized.push({
      productId,
      title: (catalogItem.title || clientTitle).slice(0, 140),
      qty,
      price: Math.round(catalogItem.price),
    });
  }

  const subtotalINR = sanitized.reduce((sum, entry) => sum + entry.price * entry.qty, 0);
  if (!Number.isFinite(subtotalINR) || subtotalINR <= 0) {
    throw new Error('Invalid cart total.');
  }

  const shippingINR = SHIPPING_RATES_INR[shippingMethod];
  const totalINR = subtotalINR + shippingINR;

  return { items: sanitized, subtotalINR, shippingINR, shippingMethod, totalINR };
}

export function getRazorpayCredentials() {
  const clean = (val) =>
    typeof val === 'string'
      ? val.replace(/[\r\n]/g, '').trim().replace(/^["']|["']$/g, '').trim()
      : '';
  const keyId = clean(process.env.RAZORPAY_KEY_ID);
  const keySecret = clean(process.env.RAZORPAY_KEY_SECRET);
  return { keyId, keySecret };
}

export function getTurnstileCredentials() {
  const clean = (val) =>
    typeof val === 'string'
      ? val.replace(/[\r\n]/g, '').trim().replace(/^["']|["']$/g, '').trim()
      : '';
  const siteKey = clean(process.env.TURNSTILE_SITE_KEY || process.env.VITE_TURNSTILE_SITE_KEY);
  const secretKey = clean(process.env.TURNSTILE_SECRET_KEY);
  return { siteKey, secretKey };
}

export function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim().slice(0, 80);
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim().slice(0, 80);
  return '';
}

export async function verifyTurnstileRequest(req, token) {
  const { secretKey } = getTurnstileCredentials();
  if (!secretKey) return { ok: true, skipped: true };
  if (typeof token !== 'string' || token.trim().length < 10 || token.length > 4096) {
    return { ok: false, error: 'Please complete the Cloudflare security check before paying.' };
  }

  const formBody = new URLSearchParams();
  formBody.set('secret', secretKey);
  formBody.set('response', token.trim());
  const clientIp = getClientIp(req);
  if (clientIp) formBody.set('remoteip', clientIp);

  const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody.toString(),
  });
  if (!resp.ok) {
    return { ok: false, error: 'Unable to verify Cloudflare security token. Please retry.' };
  }
  const outcome = await resp.json();
  if (!outcome?.success) {
    return { ok: false, error: 'Cloudflare security verification failed or expired. Please retry.' };
  }
  return { ok: true, skipped: false };
}
