import crypto from 'node:crypto';

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'ageless-keyword-v4cnq';
const FIREBASE_DATABASE_ID =
  process.env.FIREBASE_DATABASE_ID || 'ai-studio-203e84fb-1a9f-4757-9e79-51a55c3a5d7e';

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

export function applyStrictCors(req, res, methods = 'POST, OPTIONS') {
  const origin = req.headers.origin;
  if (origin) {
    const normalized = origin.replace(/\/+$/, '');
    if (!ALLOWED_ORIGINS.has(normalized)) {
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
  const price =
    typeof priceField?.doubleValue === 'number'
      ? priceField.doubleValue
      : Number(priceField?.integerValue);
  const stock =
    typeof stockField?.doubleValue === 'number'
      ? stockField.doubleValue
      : Number(stockField?.integerValue);
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(stock) || stock < 0) {
    throw new Error('Invalid product pricing metadata.');
  }
  return { price: Math.round(price), stock };
}
