import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { SEED_PRODUCTS } from './src/data/seedCatalog.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  appId: string;
  authDomain: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return null;
  }
}

const firebaseConfig = loadFirebaseConfig();
const PORT = Number(process.env.PORT || 3000);
const SANDBOX_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{4,120}$/;
const SAFE_HEX_SIG_REGEX = /^[a-fA-F0-9]{32,200}$/;

type ShippingMethod = 'india_post' | 'express_courier';

const SHIPPING_RATES_INR: Record<ShippingMethod, number> = {
  india_post: 80,
  express_courier: 120,
};

function resolveShippingMethod(raw: unknown): ShippingMethod {
  if (raw === 'india_post' || raw === 'express_courier') {
    return raw;
  }
  throw new Error('Please select a valid delivery method (India Post ₹80 or Other Courier ₹120).');
}

interface SandboxOrderEntry {
  uid: string;
  amountPaise: number;
  subtotalINR: number;
  shippingINR: number;
  shippingMethod: ShippingMethod;
  couponCode?: string;
  discountINR?: number;
  shippingDiscountINR?: number;
  expiresAt: number;
}
const sandboxOrders = new Map<string, SandboxOrderEntry>();

const COUPON_CODE_REGEX = /^[A-Z0-9-]{4,40}$/;
const couponAttemptBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitCouponAttempt(key: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxAttempts = 12;
  if (couponAttemptBuckets.size > 1000) {
    for (const [k, b] of couponAttemptBuckets.entries()) {
      if (b.resetAt <= now) couponAttemptBuckets.delete(k);
    }
  }
  const existing = couponAttemptBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    couponAttemptBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}

function normalizeCouponCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase();
}

function trackSandboxOrder(
  orderId: string,
  uid: string,
  amountPaise: number,
  subtotalINR: number,
  shippingINR: number,
  shippingMethod: ShippingMethod,
  couponMeta?: { couponCode?: string; discountINR?: number; shippingDiscountINR?: number }
): void {
  const now = Date.now();
  for (const [key, entry] of sandboxOrders.entries()) {
    if (entry.expiresAt <= now) {
      sandboxOrders.delete(key);
    }
  }
  if (sandboxOrders.size >= 500) {
    const oldestKey = sandboxOrders.keys().next().value;
    if (oldestKey) sandboxOrders.delete(oldestKey);
  }
  sandboxOrders.set(orderId, {
    uid,
    amountPaise,
    subtotalINR,
    shippingINR,
    shippingMethod,
    ...(couponMeta?.couponCode ? { couponCode: couponMeta.couponCode } : {}),
    ...(typeof couponMeta?.discountINR === 'number' ? { discountINR: couponMeta.discountINR } : {}),
    ...(typeof couponMeta?.shippingDiscountINR === 'number'
      ? { shippingDiscountINR: couponMeta.shippingDiscountINR }
      : {}),
    expiresAt: now + 60 * 60 * 1000,
  });
}

const SEED_CATALOG_FALLBACK: Record<string, { price: number; stock: number }> = Object.fromEntries(
  SEED_PRODUCTS.map((p) => [p.id, { price: p.price, stock: p.stock }])
);

interface CachedCerts {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CachedCerts | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public signing certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  certCache = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  token: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  if (!firebaseConfig?.projectId) {
    throw new Error('Firebase project configuration is unavailable.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signature algorithm.');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unrecognized signing key identifier.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, base64UrlDecode(signatureB64));
  if (!signatureValid) {
    throw new Error('Invalid authentication token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== firebaseConfig.projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${firebaseConfig.projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token has expired.');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    emailVerified: Boolean(payload.email_verified),
    token: idToken,
  };
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedFirebaseToken;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Verified email required before continuing.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Authentication failed.';
    res.status(401).json({ error: message });
  }
}

function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>([
    'https://vrindart.in',
    'https://www.vrindart.in',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (process.env.APP_URL) {
    origins.add(process.env.APP_URL.replace(/\/+$/, ''));
  }
  if (process.env.ALLOWED_ORIGIN) {
    for (const entry of process.env.ALLOWED_ORIGIN.split(',')) {
      const trimmed = entry.trim().replace(/\/+$/, '');
      if (trimmed) origins.add(trimmed);
    }
  }
  return origins;
}

const allowedOrigins = buildAllowedOrigins();

const BLOCKED_PROBE_REGEX =
  /(\/\.(env|git|hg|svn|htaccess|htpasswd|ds_store)|\/wp-(admin|login|content|includes)|\/xmlrpc\.php|\/phpinfo|\/cgi-bin|\/\.\.)/i;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}
const apiRateBuckets = new Map<string, RateLimitBucket>();

function getRealClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim().slice(0, 80);
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 80);
}

function rateLimitApi(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 60;
  const ipKey = getRealClientIp(req);

  if (apiRateBuckets.size > 5000) {
    for (const [key, bucket] of apiRateBuckets.entries()) {
      if (bucket.resetAt <= now) apiRateBuckets.delete(key);
    }
    if (apiRateBuckets.size > 5000) {
      const oldest = apiRateBuckets.keys().next().value;
      if (oldest) apiRateBuckets.delete(oldest);
    }
  }

  const existing = apiRateBuckets.get(ipKey);
  if (!existing || existing.resetAt <= now) {
    apiRateBuckets.set(ipKey, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: 'Too many requests from this connection. Please wait a moment and try again.',
    });
    return;
  }

  existing.count += 1;
  next();
}

function enforceConnectionSecurity(req: Request, res: Response, next: NextFunction): void {
  const rawHost = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  const hostname = rawHost.split(':')[0].toLowerCase();
  const forwardedProto = (req.headers['x-forwarded-proto'] || '')
    .toString()
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isLocalHost =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '';
  const isHttps = req.secure || forwardedProto === 'https';

  if (process.env.NODE_ENV === 'production' && !isLocalHost && forwardedProto === 'http' && rawHost) {
    res.redirect(301, `https://${rawHost}${req.originalUrl}`);
    return;
  }

  let decodedPath = req.path;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    res.status(400).send('Malformed request path.');
    return;
  }

  if (BLOCKED_PROBE_REGEX.test(decodedPath) || decodedPath.includes('..')) {
    res.status(403).send('Forbidden');
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")'
  );

  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    res.setHeader(
      'Content-Security-Policy',
      "upgrade-insecure-requests; object-src 'none'; base-uri 'self'"
    );
  }

  next();
}

function applyStrictCors(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('CDN-Cache-Control', 'no-store');
  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();

  if (origin) {
    const normalizedOrigin = origin.replace(/\/+$/, '');
    let originHost = '';
    try {
      originHost = new URL(normalizedOrigin).host;
    } catch {
      originHost = '';
    }
    const isSameHost = Boolean(hostHeader && originHost === hostHeader);
    if (allowedOrigins.has(normalizedOrigin) || isSameHost) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    } else {
      res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
      return;
    }
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

interface CartItemPayload {
  productId: string;
  title: string;
  qty: number;
  price: number;
}

function readFirestoreNumber(field: { integerValue?: string; doubleValue?: number } | undefined): number {
  if (!field) return NaN;
  if (typeof field.doubleValue === 'number') return field.doubleValue;
  if (typeof field.integerValue === 'string') return Number(field.integerValue);
  return NaN;
}

function readFirestoreString(field: { stringValue?: string } | undefined): string {
  return typeof field?.stringValue === 'string' ? field.stringValue : '';
}

function readFirestoreBoolean(field: { booleanValue?: boolean } | undefined): boolean {
  return Boolean(field?.booleanValue);
}

function readFirestoreTimestampMs(field: { timestampValue?: string } | undefined): number | null {
  if (typeof field?.timestampValue !== 'string' || !field.timestampValue) return null;
  const ms = Date.parse(field.timestampValue);
  return Number.isFinite(ms) ? ms : null;
}

function readFirestoreStringArray(
  field: { arrayValue?: { values?: Array<{ stringValue?: string }> } } | undefined
): string[] {
  const vals = field?.arrayValue?.values;
  if (!Array.isArray(vals)) return [];
  return vals
    .map((v) => (typeof v?.stringValue === 'string' ? v.stringValue.trim().toLowerCase() : ''))
    .filter(Boolean);
}

interface VerifiedCouponResult {
  code: string;
  label: string;
  kind: 'first_customer_free' | 'creator_free' | 'promo_discount';
  discountType: 'free_all' | 'percent' | 'flat';
  discountValue: number;
  freeShipping: boolean;
  minSubtotalINR: number;
  maxUses: number;
  usedCount: number;
  lockId: string;
  productDiscountINR: number;
  shippingDiscountINR: number;
  totalDiscountINR: number;
  finalTotalINR: number;
}

async function userHasPriorOrders(authUser: VerifiedFirebaseToken): Promise<boolean> {
  if (!firebaseConfig?.projectId) return false;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;
  const resp = await fetch(runQueryUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authUser.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'orders' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'userId' },
            op: 'EQUAL',
            value: { stringValue: authUser.uid },
          },
        },
        limit: 1,
      },
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) {
    throw new Error('Unable to verify order history for first-customer offer.');
  }
  const rows = (await resp.json()) as Array<{ document?: unknown }>;
  return Array.isArray(rows) && rows.some((r) => Boolean(r && r.document));
}

async function verifyCouponForOrder(params: {
  rawCode: unknown;
  authUser: VerifiedFirebaseToken;
  subtotalINR: number;
  shippingINR: number;
}): Promise<VerifiedCouponResult> {
  const code = normalizeCouponCode(params.rawCode);
  if (!COUPON_CODE_REGEX.test(code)) {
    throw new Error('Invalid coupon code format.');
  }
  if (!firebaseConfig?.projectId) {
    throw new Error('Coupon service is temporarily unavailable.');
  }
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents`;

  const couponResp = await fetch(`${baseUrl}/coupons/${encodeURIComponent(code)}`, {
    headers: { Authorization: `Bearer ${params.authUser.token}` },
    signal: AbortSignal.timeout(5000),
  });
  if (couponResp.status === 404) {
    throw new Error('Coupon code not found. Please check the spelling and try again.');
  }
  if (!couponResp.ok) {
    throw new Error('Unable to verify coupon code right now.');
  }

  const docData = (await couponResp.json()) as {
    fields?: Record<string, Record<string, unknown>>;
  };
  const f = docData.fields || {};
  const active = readFirestoreBoolean(f.active as { booleanValue?: boolean } | undefined);
  const label = readFirestoreString(f.label as { stringValue?: string } | undefined) || code;
  const kindRaw = readFirestoreString(f.kind as { stringValue?: string } | undefined);
  const kind: VerifiedCouponResult['kind'] =
    kindRaw === 'first_customer_free' || kindRaw === 'creator_free' ? kindRaw : 'promo_discount';
  const discountTypeRaw = readFirestoreString(
    f.discountType as { stringValue?: string } | undefined
  );
  const discountType: VerifiedCouponResult['discountType'] =
    discountTypeRaw === 'free_all' || discountTypeRaw === 'percent' || discountTypeRaw === 'flat'
      ? discountTypeRaw
      : 'flat';
  const discountValue = readFirestoreNumber(
    f.discountValue as { integerValue?: string; doubleValue?: number } | undefined
  );
  const freeShipping = readFirestoreBoolean(
    f.freeShipping as { booleanValue?: boolean } | undefined
  );
  const minSubtotalINR = Math.max(
    0,
    readFirestoreNumber(
      f.minSubtotalINR as { integerValue?: string; doubleValue?: number } | undefined
    ) || 0
  );
  const maxUses = Math.max(
    1,
    Math.round(
      readFirestoreNumber(f.maxUses as { integerValue?: string; doubleValue?: number } | undefined) ||
        1
    )
  );
  const usedCount = Math.max(
    0,
    Math.round(
      readFirestoreNumber(
        f.usedCount as { integerValue?: string; doubleValue?: number } | undefined
      ) || 0
    )
  );
  const expiresAtMs = readFirestoreTimestampMs(
    f.expiresAt as { timestampValue?: string } | undefined
  );
  const allowedEmails = readFirestoreStringArray(
    f.allowedEmails as { arrayValue?: { values?: Array<{ stringValue?: string }> } } | undefined
  );

  if (!active) {
    throw new Error('This coupon code is no longer active.');
  }
  if (expiresAtMs !== null && Date.now() >= expiresAtMs) {
    throw new Error('This coupon code has expired.');
  }
  if (usedCount >= maxUses) {
    throw new Error(
      maxUses === 1
        ? 'This single-use coupon code has already been redeemed.'
        : 'This coupon code has reached its maximum redemption limit.'
    );
  }
  if (
    allowedEmails.length > 0 &&
    !allowedEmails.includes(params.authUser.email.trim().toLowerCase())
  ) {
    throw new Error('This coupon code is restricted to invited email addresses.');
  }
  if (params.subtotalINR < minSubtotalINR) {
    throw new Error(`Minimum order subtotal of ₹${minSubtotalINR} is required for this coupon.`);
  }

  const lockId = maxUses === 1 ? code : `${code}_${params.authUser.uid}`;
  const lockResp = await fetch(`${baseUrl}/couponLocks/${encodeURIComponent(lockId)}`, {
    headers: { Authorization: `Bearer ${params.authUser.token}` },
    signal: AbortSignal.timeout(5000),
  });
  if (lockResp.ok) {
    throw new Error(
      maxUses === 1
        ? 'This single-use coupon code has already been redeemed.'
        : 'You have already redeemed this coupon code on your account.'
    );
  }

  if (kind === 'first_customer_free') {
    const hasOrders = await userHasPriorOrders(params.authUser);
    if (hasOrders) {
      throw new Error('This coupon is valid only for first-time Vrindart customers.');
    }
  }

  let productDiscountINR = 0;
  let shippingDiscountINR = 0;

  if (discountType === 'free_all') {
    productDiscountINR = params.subtotalINR;
    shippingDiscountINR = params.shippingINR;
  } else if (discountType === 'percent') {
    const pct = Math.max(0, Math.min(100, Number(discountValue) || 0));
    productDiscountINR = Math.min(params.subtotalINR, Math.round((params.subtotalINR * pct) / 100));
    shippingDiscountINR = freeShipping ? params.shippingINR : 0;
  } else {
    const flat = Math.max(0, Math.round(Number(discountValue) || 0));
    productDiscountINR = Math.min(params.subtotalINR, flat);
    shippingDiscountINR = freeShipping ? params.shippingINR : 0;
  }

  const totalDiscountINR = productDiscountINR + shippingDiscountINR;
  const finalTotalINR = Math.max(0, params.subtotalINR + params.shippingINR - totalDiscountINR);

  return {
    code,
    label,
    kind,
    discountType,
    discountValue,
    freeShipping,
    minSubtotalINR,
    maxUses,
    usedCount,
    lockId,
    productDiscountINR,
    shippingDiscountINR,
    totalDiscountINR,
    finalTotalINR,
  };
}

async function fetchAuthoritativeProduct(
  productId: string
): Promise<{ price: number; stock: number; title?: string } | null> {
  if (!firebaseConfig?.projectId) return null;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/products/${encodeURIComponent(productId)}`;

  const resp = await fetch(docUrl);
  if (resp.status === 404) {
    return null;
  }
  if (!resp.ok) {
    throw new Error('Unable to verify product pricing from catalog.');
  }
  const docData = (await resp.json()) as {
    fields?: {
      price?: { integerValue?: string; doubleValue?: number };
      stock?: { integerValue?: string; doubleValue?: number };
      title?: { stringValue?: string };
    };
  };
  const price = readFirestoreNumber(docData.fields?.price);
  const stock = readFirestoreNumber(docData.fields?.stock);
  const title = readFirestoreString(docData.fields?.title);
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(stock) || stock < 0) {
    throw new Error('Catalog product metadata is invalid.');
  }
  return { price, stock, title: title || undefined };
}

async function isFirestoreCatalogEmpty(): Promise<boolean> {
  if (!firebaseConfig?.projectId) return true;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const listUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/products?pageSize=1`;
  const resp = await fetch(listUrl);
  if (!resp.ok) return false;
  const data = (await resp.json()) as { documents?: unknown[] };
  return !Array.isArray(data.documents) || data.documents.length === 0;
}

async function computeVerifiedTotalINR(
  items: unknown,
  shippingMethodRaw: unknown
): Promise<{
  items: CartItemPayload[];
  subtotal: number;
  shipping: number;
  shippingMethod: ShippingMethod;
  total: number;
}> {
  const shippingMethod = resolveShippingMethod(shippingMethodRaw);

  if (!Array.isArray(items) || items.length === 0 || items.length > 25) {
    throw new Error('Cart must contain between 1 and 25 items.');
  }

  let emptyCatalogChecked: boolean | null = null;
  const aggregatedQty = new Map<string, number>();
  const productCache = new Map<string, { price: number; stock: number; title?: string }>();
  const sanitized: CartItemPayload[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Invalid cart item entry.');
    }
    const raw = item as Record<string, unknown>;
    const productId = typeof raw.productId === 'string' ? raw.productId.trim() : '';
    const clientTitle = typeof raw.title === 'string' ? raw.title.trim() : '';
    const qty = Number(raw.qty);

    if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
      throw new Error('Invalid product identifier.');
    }
    if (!clientTitle || clientTitle.length > 140) {
      throw new Error('Invalid product title.');
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new Error('Item quantity must be between 1 and 99.');
    }

    let authoritative = productCache.get(productId) || null;
    if (!authoritative) {
      authoritative = await fetchAuthoritativeProduct(productId);
      if (!authoritative) {
        if (emptyCatalogChecked === null) {
          emptyCatalogChecked = await isFirestoreCatalogEmpty();
        }
        if (emptyCatalogChecked && SEED_CATALOG_FALLBACK[productId]) {
          authoritative = SEED_CATALOG_FALLBACK[productId];
        } else {
          throw new Error(`Product "${clientTitle}" is no longer available in the catalog.`);
        }
      }
      productCache.set(productId, authoritative);
    }

    const totalQtyForProduct = (aggregatedQty.get(productId) || 0) + qty;
    aggregatedQty.set(productId, totalQtyForProduct);

    if (authoritative.stock <= 0) {
      throw new Error(`"${authoritative.title || clientTitle}" is currently out of stock.`);
    }
    if (totalQtyForProduct > authoritative.stock || totalQtyForProduct > 99) {
      throw new Error(
        `Only ${authoritative.stock} unit(s) of "${authoritative.title || clientTitle}" are currently in stock.`
      );
    }

    sanitized.push({
      productId,
      title: (authoritative.title || clientTitle).slice(0, 140),
      qty,
      price: Math.round(authoritative.price),
    });
  }

  const subtotal = sanitized.reduce((sum, entry) => sum + entry.price * entry.qty, 0);
  const shipping = SHIPPING_RATES_INR[shippingMethod];
  const total = subtotal + shipping;
  return { items: sanitized, subtotal, shipping, shippingMethod, total };
}

const SERVER_FAQ_ITEMS = [
  {
    question: 'What material are Vrindart idols and decor figurines made from?',
    answer:
      'Vrindart idols and decor sculptures are cast in small batches using high-density pure white cement inside precision silicone molds at our Muzaffarnagar, Uttar Pradesh workshop, then cured naturally and either left matte stone-white or hand-painted with mineral acrylics and gold accents.',
  },
  {
    question: 'How tall are Vrindart White Cement Ganesh & Lakshmi idols?',
    answer:
      'Our flagship White Cement Ganesh & Lakshmi sets, Baby Ganesha, and Festive Altar editions measure 8.5 cm tall for home mandirs, office desks, dashboards, and gifting.',
  },
  {
    question: 'How does Vrindart pack fragile white cement murtis for shipping across India?',
    answer:
      'Standard 8.5 cm idol pairs ship inside a dedicated 10 × 8 × 6 cm cushioned twin-divider box with bubble compartments protecting each crown and lotus base.',
  },
  {
    question: 'What are the pan-India delivery charges and India Post pickup rules?',
    answer:
      'Pan-India shipping from Muzaffarnagar (251001) is ₹80 via India Post Registered Parcel (if doorstep delivery is unavailable, collect from your nearest Post Office) or ₹120 via Other Courier.',
  },
  {
    question: 'What is Vrindart’s transit damage refund policy?',
    answer:
      'Refund or replacement for transit damage is valid only with a continuous, uncut 360-degree unboxing video starting from the sealed parcel emailed within 48 hours to support@vrindart.in.',
  },
  {
    question: 'Are raw unpainted white cement idols available for DIY painting?',
    answer:
      'Yes. Our Matte Raw White Cement Lakshmi Idol (8.5 cm, 195 g) is cast in pure unpigmented stone-white cement without surface paint for minimalist spaces and DIY painting.',
  },
];

function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface CatalogSummaryItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  dimensions: string;
  care: string;
  imageUrl: string;
  artisanOrigin: string;
}

async function createServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(enforceConnectionSecurity);

  const cleanEnv = (val?: string) =>
    (val || '').replace(/[\r\n]/g, '').trim().replace(/^["']|["']$/g, '').trim();

  // Canonical 301 Redirects for legacy .html aliases, deprecated routes, and trailing slashes
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const qIdx = req.originalUrl.indexOf('?');
    const querySuffix = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';
    const pathname = req.path;

    const legacyMap: Record<string, string> = {
      '/index.html': '/',
      '/shop.html': '/shop',
      '/product.html': '/product',
      '/about.html': '/about',
      '/faq.html': '/faq',
      '/foundation': '/',
      '/foundation/': '/',
      '/foundation.html': '/',
    };

    if (legacyMap[pathname]) {
      res.redirect(301, `${legacyMap[pathname]}${querySuffix}`);
      return;
    }

    if (
      pathname.length > 1 &&
      pathname.endsWith('/') &&
      !pathname.startsWith('/api/') &&
      !pathname.startsWith('/assets/')
    ) {
      res.redirect(301, `${pathname.slice(0, -1)}${querySuffix}`);
      return;
    }

    next();
  });

  app.use(express.json({ limit: '64kb' }));
  app.use('/api', rateLimitApi, applyStrictCors);

  app.get('/api/config', (_req: Request, res: Response) => {
    const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID) || null;
    const hasSecret = Boolean(cleanEnv(process.env.RAZORPAY_KEY_SECRET));
    const turnstileSiteKey =
      cleanEnv(process.env.TURNSTILE_SITE_KEY || process.env.VITE_TURNSTILE_SITE_KEY) || null;
    const hasTurnstileSecret = Boolean(cleanEnv(process.env.TURNSTILE_SECRET_KEY));
    res.json({
      brandDomain: 'vrindart.in',
      atelierLocation: 'Muzaffarnagar, Uttar Pradesh',
      razorpayConfigured: Boolean(keyId && hasSecret),
      razorpayMode: keyId?.startsWith('rzp_live_') ? 'live' : keyId ? 'test' : 'sandbox',
      razorpayKeyId: keyId,
      turnstileEnabled: Boolean(turnstileSiteKey && hasTurnstileSecret),
      turnstileSiteKey,
      currency: 'INR',
      shippingRatesINR: SHIPPING_RATES_INR,
    });
  });

  interface CachedPinData {
    expiresAt: number;
    status: number;
    payload: Record<string, unknown>;
  }
  const pincodeLookupCache = new Map<string, CachedPinData>();

  const addBusinessDaysLabel = (days: number): string => {
    const date = new Date();
    let added = 0;
    while (added < days) {
      date.setDate(date.getDate() + 1);
      if (date.getDay() !== 0) added += 1;
    }
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  const inferPinZone = (pin: string) => {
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
    if (
      (twoDigits >= 11 && twoDigits <= 16) ||
      (twoDigits >= 20 && twoDigits <= 34) ||
      (twoDigits >= 45 && twoDigits <= 48)
    ) {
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
  };

  app.get('/api/pincode', async (req: Request, res: Response) => {
    const rawPin =
      typeof req.query.pin === 'string' ? req.query.pin.replace(/\D/g, '').slice(0, 6) : '';
    if (!/^[1-8]\d{5}$/.test(rawPin)) {
      res.status(400).json({
        valid: false,
        error: 'Please enter a valid 6-digit Indian PIN code (starting with 1–8).',
      });
      return;
    }

    const now = Date.now();
    const cached = pincodeLookupCache.get(rawPin);
    if (cached && cached.expiresAt > now) {
      res.status(cached.status).json(cached.payload);
      return;
    }

    const zone = inferPinZone(rawPin);
    let postOffices: Array<{
      name: string;
      branchType: string;
      deliveryStatus: string;
      district: string;
      division: string;
      state: string;
    }> = [];
    let district = '';
    let state = '';
    let source: 'india_post_api' | 'zone_estimate' = 'zone_estimate';
    let foundInPostalDir = true;

    try {
      const resp = await fetch(`https://api.postalpincode.in/pincode/${rawPin}`, {
        signal: AbortSignal.timeout(4500),
        headers: { Accept: 'application/json' },
      });
      if (resp.ok) {
        const json = (await resp.json()) as Array<{
          Status?: string;
          PostOffice?: Array<Record<string, unknown>>;
        }>;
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
      // Fallback to realistic zone estimation
    }

    const status = foundInPostalDir ? 200 : 404;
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
          rateINR: SHIPPING_RATES_INR.india_post,
          etaLabel: zone.indiaPost.label,
          dateWindow: `${addBusinessDaysLabel(zone.indiaPost.minDays)} – ${addBusinessDaysLabel(zone.indiaPost.maxDays)}`,
        },
        express_courier: {
          rateINR: SHIPPING_RATES_INR.express_courier,
          etaLabel: zone.courier.label,
          dateWindow: `${addBusinessDaysLabel(zone.courier.minDays)} – ${addBusinessDaysLabel(zone.courier.maxDays)}`,
        },
      },
      ...(foundInPostalDir
        ? {}
        : {
            error: `PIN code ${rawPin} was not found in the India Post directory. Please verify the digits.`,
          }),
    };

    if (pincodeLookupCache.size >= 1000) {
      const oldest = pincodeLookupCache.keys().next().value;
      if (oldest) pincodeLookupCache.delete(oldest);
    }
    if (foundInPostalDir) {
      pincodeLookupCache.set(rawPin, {
        expiresAt: now + 6 * 60 * 60 * 1000,
        status,
        payload,
      });
    }

    res.status(status).json(payload);
  });

  app.post('/api/apply-coupon', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rateKey = `${req.authUser!.uid}:${getRealClientIp(req)}`;
      if (!rateLimitCouponAttempt(rateKey)) {
        res.status(429).json({
          valid: false,
          error: 'Too many coupon attempts. Please wait a minute and try again.',
        });
        return;
      }

      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ valid: false, error: 'Invalid coupon request.' });
        return;
      }
      const { couponCode, items, shippingMethod: rawShippingMethod } = body as {
        couponCode?: unknown;
        items?: unknown;
        shippingMethod?: unknown;
      };
      const computed = await computeVerifiedTotalINR(items, rawShippingMethod);
      const coupon = await verifyCouponForOrder({
        rawCode: couponCode,
        authUser: req.authUser!,
        subtotalINR: computed.subtotal,
        shippingINR: computed.shipping,
      });

      res.json({
        valid: true,
        code: coupon.code,
        label: coupon.label,
        kind: coupon.kind,
        discountType: coupon.discountType,
        freeShipping: coupon.freeShipping,
        maxUses: coupon.maxUses,
        lockId: coupon.lockId,
        subtotalINR: computed.subtotal,
        shippingINR: computed.shipping,
        productDiscountINR: coupon.productDiscountINR,
        shippingDiscountINR: coupon.shippingDiscountINR,
        discountAmountINR: coupon.totalDiscountINR,
        totalINR: coupon.finalTotalINR,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to apply coupon code.';
      res.status(400).json({ valid: false, error: message });
    }
  });

  app.post('/api/redeem-free-order', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rateKey = `${req.authUser!.uid}:${getRealClientIp(req)}`;
      if (!rateLimitCouponAttempt(rateKey)) {
        res.status(429).json({
          error: 'Too many redemption attempts. Please wait a minute and try again.',
        });
        return;
      }

      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid redemption payload.' });
        return;
      }
      const {
        couponCode,
        items,
        shippingMethod: rawShippingMethod,
        turnstileToken,
      } = body as {
        couponCode?: unknown;
        items?: unknown;
        shippingMethod?: unknown;
        turnstileToken?: unknown;
      };

      const turnstileSecret = cleanEnv(process.env.TURNSTILE_SECRET_KEY);
      if (turnstileSecret) {
        if (
          typeof turnstileToken !== 'string' ||
          turnstileToken.trim().length < 10 ||
          turnstileToken.length > 4096
        ) {
          res.status(403).json({
            error: 'Please complete the Cloudflare security check before claiming this offer.',
          });
          return;
        }
        const formBody = new URLSearchParams();
        formBody.set('secret', turnstileSecret);
        formBody.set('response', turnstileToken.trim());
        const remoteIp = getRealClientIp(req);
        if (remoteIp && remoteIp !== 'unknown') formBody.set('remoteip', remoteIp);
        const cfResp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formBody.toString(),
        });
        const cfOutcome = cfResp.ok ? ((await cfResp.json()) as { success?: boolean }) : null;
        if (!cfOutcome?.success) {
          res.status(403).json({
            error: 'Cloudflare security verification failed or expired. Please retry.',
          });
          return;
        }
      }

      const computed = await computeVerifiedTotalINR(items, rawShippingMethod);
      const coupon = await verifyCouponForOrder({
        rawCode: couponCode,
        authUser: req.authUser!,
        subtotalINR: computed.subtotal,
        shippingINR: computed.shipping,
      });

      if (coupon.discountType !== 'free_all' || !coupon.freeShipping || coupon.finalTotalINR !== 0) {
        res.status(400).json({
          error: 'This coupon does not cover 100% of the order and delivery fee.',
        });
        return;
      }

      const orderId = `order_cpn_${crypto.randomBytes(6).toString('hex')}`;
      const paymentId = `pay_cpn_${crypto.randomBytes(6).toString('hex')}`;
      const receiptSecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET) || SANDBOX_SIGNING_SECRET;
      const signature = crypto
        .createHmac('sha256', receiptSecret)
        .update(`${orderId}|${paymentId}|${coupon.code}|${req.authUser!.uid}`)
        .digest('hex');

      res.json({
        authorized: true,
        orderId,
        paymentId,
        signature,
        couponCode: coupon.code,
        couponLabel: coupon.label,
        couponKind: coupon.kind,
        lockId: coupon.lockId,
        maxUses: coupon.maxUses,
        verifiedItems: computed.items,
        verifiedSubtotalINR: computed.subtotal,
        verifiedShippingINR: computed.shipping,
        verifiedShippingMethod: computed.shippingMethod,
        verifiedShippingDiscountINR: coupon.shippingDiscountINR,
        verifiedDiscountAmountINR: coupon.totalDiscountINR,
        verifiedAmountINR: 0,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to redeem coupon order.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/create-order', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid request payload.' });
        return;
      }
      const {
        items,
        shippingMethod: rawShippingMethod,
        couponCode: rawCouponCode,
        turnstileToken,
      } = body as {
        items?: unknown;
        shippingMethod?: unknown;
        couponCode?: unknown;
        turnstileToken?: unknown;
      };

      const turnstileSecret = cleanEnv(process.env.TURNSTILE_SECRET_KEY);
      if (turnstileSecret) {
        if (typeof turnstileToken !== 'string' || turnstileToken.trim().length < 10 || turnstileToken.length > 4096) {
          res.status(403).json({
            error: 'Please complete the Cloudflare security check before paying.',
          });
          return;
        }
        const formBody = new URLSearchParams();
        formBody.set('secret', turnstileSecret);
        formBody.set('response', turnstileToken.trim());
        const remoteIp = getRealClientIp(req);
        if (remoteIp && remoteIp !== 'unknown') formBody.set('remoteip', remoteIp);
        const cfResp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formBody.toString(),
        });
        const cfOutcome = cfResp.ok ? ((await cfResp.json()) as { success?: boolean }) : null;
        if (!cfOutcome?.success) {
          res.status(403).json({
            error: 'Cloudflare security verification failed or expired. Please retry.',
          });
          return;
        }
      }

      const { subtotal, shipping, shippingMethod, total: rawTotal } = await computeVerifiedTotalINR(
        items,
        rawShippingMethod
      );

      let total = rawTotal;
      let appliedCoupon: VerifiedCouponResult | null = null;
      if (typeof rawCouponCode === 'string' && rawCouponCode.trim()) {
        appliedCoupon = await verifyCouponForOrder({
          rawCode: rawCouponCode,
          authUser: req.authUser!,
          subtotalINR: subtotal,
          shippingINR: shipping,
        });
        if (appliedCoupon.finalTotalINR === 0) {
          res.status(400).json({
            error: 'This coupon makes your order 100% free — click "Claim Free Order" instead.',
          });
          return;
        }
        total = appliedCoupon.finalTotalINR;
      }

      const amountPaise = Math.round(total * 100);
      const receipt = `vrd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

      const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID);
      const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);

      if (keyId && keySecret) {
        const authString = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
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
              uid: req.authUser?.uid || '',
              store: 'vrindart.in',
              origin: 'Muzaffarnagar, Uttar Pradesh',
              shippingMethod,
              shippingINR: String(shipping),
              ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
            },
          }),
        });

        if (!rzpResp.ok) {
          console.error(`Razorpay order creation rejected with HTTP ${rzpResp.status}`);
          res.status(502).json({
            error:
              'Payment gateway order creation failed. Please verify payment gateway configuration or try again.',
          });
          return;
        }

        const rzpOrder = (await rzpResp.json()) as { id: string; amount: number; currency: string };
        res.json({
          mode: 'razorpay',
          orderId: rzpOrder.id,
          amount: rzpOrder.amount,
          amountINR: total,
          subtotalINR: subtotal,
          shippingINR: shipping,
          shippingMethod,
          currency: rzpOrder.currency,
          keyId,
          ...(appliedCoupon
            ? {
                couponCode: appliedCoupon.code,
                discountAmountINR: appliedCoupon.totalDiscountINR,
                shippingDiscountINR: appliedCoupon.shippingDiscountINR,
                lockId: appliedCoupon.lockId,
              }
            : {}),
        });
        return;
      }

      const sandboxOrderId = `order_vrd_${crypto.randomBytes(6).toString('hex')}`;
      const sandboxPaymentId = `pay_vrd_${crypto.randomBytes(6).toString('hex')}`;
      const sandboxSignature = crypto
        .createHmac('sha256', SANDBOX_SIGNING_SECRET)
        .update(`${sandboxOrderId}|${sandboxPaymentId}`)
        .digest('hex');

      trackSandboxOrder(
        sandboxOrderId,
        req.authUser!.uid,
        amountPaise,
        subtotal,
        shipping,
        shippingMethod,
        appliedCoupon
          ? {
              couponCode: appliedCoupon.code,
              discountINR: appliedCoupon.totalDiscountINR,
              shippingDiscountINR: appliedCoupon.shippingDiscountINR,
            }
          : undefined
      );

      res.json({
        mode: 'razorpay_test',
        orderId: sandboxOrderId,
        previewPaymentId: sandboxPaymentId,
        previewSignature: sandboxSignature,
        amount: amountPaise,
        amountINR: total,
        subtotalINR: subtotal,
        shippingINR: shipping,
        shippingMethod,
        currency: 'INR',
        keyId: null,
        ...(appliedCoupon
          ? {
              couponCode: appliedCoupon.code,
              discountAmountINR: appliedCoupon.totalDiscountINR,
              shippingDiscountINR: appliedCoupon.shippingDiscountINR,
              lockId: appliedCoupon.lockId,
            }
          : {}),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create payment order.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/verify-payment', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ verified: false, error: 'Invalid verification payload.' });
        return;
      }

      const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        mode,
        items,
        shippingMethod: rawShippingMethod,
        couponCode: rawCouponCode,
      } = body as {
        razorpay_order_id?: unknown;
        razorpay_payment_id?: unknown;
        razorpay_signature?: unknown;
        mode?: unknown;
        items?: unknown;
        shippingMethod?: unknown;
        couponCode?: unknown;
      };

      const orderId = typeof razorpay_order_id === 'string' ? razorpay_order_id.trim() : '';
      const paymentId = typeof razorpay_payment_id === 'string' ? razorpay_payment_id.trim() : '';
      const signature = typeof razorpay_signature === 'string' ? razorpay_signature.trim() : '';

      if (
        !SAFE_ID_REGEX.test(orderId) ||
        !SAFE_ID_REGEX.test(paymentId) ||
        !SAFE_HEX_SIG_REGEX.test(signature)
      ) {
        res.status(400).json({ verified: false, error: 'Invalid Razorpay verification parameters.' });
        return;
      }

      const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID);
      const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
      const liveConfigured = Boolean(keyId && keySecret);

      if (liveConfigured && mode === 'razorpay_test') {
        res.status(400).json({ verified: false, error: 'Live Razorpay verification is enforced.' });
        return;
      }

      const secretToUse = liveConfigured ? keySecret : SANDBOX_SIGNING_SECRET;

      const expectedSignature = crypto
        .createHmac('sha256', secretToUse)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(signature.toLowerCase(), 'utf8');
      const expBuf = Buffer.from(expectedSignature.toLowerCase(), 'utf8');

      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.status(400).json({ verified: false, error: 'Payment signature verification failed.' });
        return;
      }

      const resolvedShipping = resolveShippingMethod(rawShippingMethod);

      let verifiedAmountINR: number | undefined;
      let verifiedSubtotalINR: number | undefined;
      let verifiedShippingINR: number = SHIPPING_RATES_INR[resolvedShipping];
      let verifiedShippingMethod: ShippingMethod = resolvedShipping;
      let verifiedItems: CartItemPayload[] | undefined;
      let verifiedCoupon: VerifiedCouponResult | null = null;

      if (items !== undefined) {
        const computed = await computeVerifiedTotalINR(items, resolvedShipping);
        verifiedAmountINR = computed.total;
        verifiedSubtotalINR = computed.subtotal;
        verifiedShippingINR = computed.shipping;
        verifiedShippingMethod = computed.shippingMethod;
        verifiedItems = computed.items;
        if (typeof rawCouponCode === 'string' && rawCouponCode.trim()) {
          verifiedCoupon = await verifyCouponForOrder({
            rawCode: rawCouponCode,
            authUser: req.authUser!,
            subtotalINR: computed.subtotal,
            shippingINR: computed.shipping,
          });
          verifiedAmountINR = verifiedCoupon.finalTotalINR;
        }
      }

      if (liveConfigured) {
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
          res.status(502).json({
            verified: false,
            error: 'Unable to confirm transaction details with Razorpay gateway.',
          });
          return;
        }

        const rzpOrder = (await orderResp.json()) as {
          id?: string;
          amount?: number;
          currency?: string;
          notes?: { uid?: string; shippingMethod?: string; couponCode?: string };
        };
        const rzpPayment = (await paymentResp.json()) as {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
        };

        if (
          rzpOrder.id !== orderId ||
          rzpOrder.currency !== 'INR' ||
          rzpOrder.notes?.uid !== req.authUser?.uid ||
          (rzpOrder.notes?.shippingMethod &&
            rzpOrder.notes.shippingMethod !== resolvedShipping) ||
          rzpPayment.order_id !== orderId ||
          rzpPayment.currency !== 'INR' ||
          rzpPayment.amount !== rzpOrder.amount ||
          (rzpPayment.status !== 'captured' && rzpPayment.status !== 'authorized')
        ) {
          res.status(400).json({
            verified: false,
            error: 'Payment transaction details do not match your account or order.',
          });
          return;
        }

        const rzpAmountINR = Math.round(Number(rzpOrder.amount || 0) / 100);
        if (verifiedAmountINR !== undefined && rzpAmountINR !== verifiedAmountINR) {
          res.status(400).json({
            verified: false,
            error: 'Paid amount does not match authoritative catalog pricing and delivery fee.',
          });
          return;
        }
        verifiedAmountINR = rzpAmountINR;
        if (verifiedSubtotalINR === undefined) {
          verifiedSubtotalINR = Math.max(0, rzpAmountINR - verifiedShippingINR);
        }
      } else {
        const sandboxEntry = sandboxOrders.get(orderId);
        if (
          !sandboxEntry ||
          sandboxEntry.uid !== req.authUser?.uid ||
          sandboxEntry.shippingMethod !== resolvedShipping
        ) {
          res.status(400).json({
            verified: false,
            error: 'Sandbox order session expired or delivery selection mismatch.',
          });
          return;
        }
        if (
          verifiedAmountINR !== undefined &&
          sandboxEntry.amountPaise !== Math.round(verifiedAmountINR * 100)
        ) {
          res.status(400).json({
            verified: false,
            error: 'Sandbox order total does not match authoritative catalog pricing.',
          });
          return;
        }
        verifiedAmountINR = Math.round(sandboxEntry.amountPaise / 100);
        verifiedSubtotalINR = sandboxEntry.subtotalINR;
        verifiedShippingINR = sandboxEntry.shippingINR;
        verifiedShippingMethod = sandboxEntry.shippingMethod;
        sandboxOrders.delete(orderId);
      }

      res.json({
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
        verifiedByUid: req.authUser?.uid,
        ...(verifiedCoupon
          ? {
              couponCode: verifiedCoupon.code,
              discountAmountINR: verifiedCoupon.totalDiscountINR,
              shippingDiscountINR: verifiedCoupon.shippingDiscountINR,
              lockId: verifiedCoupon.lockId,
            }
          : {}),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment verification failed.';
      res.status(400).json({ verified: false, error: message });
    }
  });

  const escapeXml = (str: string) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const resolvePublicOrigin = (req: Request): string => {
    const host = (req.headers['x-forwarded-host'] || req.headers.host || 'vrindart.in')
      .toString()
      .split(',')[0]
      .trim();
    if (host.includes('vrindart.in')) return 'https://vrindart.in';
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .toString()
      .split(',')[0]
      .trim();
    return `${proto}://${host}`;
  };

  let catalogSummaryCache: { items: CatalogSummaryItem[]; expiresAt: number } | null = null;

  const fetchPublicCatalogSummary = async (): Promise<CatalogSummaryItem[]> => {
    const now = Date.now();
    if (catalogSummaryCache && catalogSummaryCache.expiresAt > now) {
      return catalogSummaryCache.items;
    }

    const fallbackList: CatalogSummaryItem[] = SEED_PRODUCTS.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      description: p.description,
      category: p.category,
      price: p.price,
      stock: p.stock,
      dimensions: p.dimensions,
      care: p.care,
      imageUrl: p.imageUrl,
      artisanOrigin: p.artisanOrigin,
    }));

    if (!firebaseConfig?.projectId) return fallbackList;
    try {
      const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
      const listUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/products?pageSize=200`;
      const resp = await fetch(listUrl, { signal: AbortSignal.timeout(4000) });
      if (!resp.ok) return fallbackList;
      const data = (await resp.json()) as {
        documents?: Array<{
          name?: string;
          fields?: {
            title?: { stringValue?: string };
            subtitle?: { stringValue?: string };
            description?: { stringValue?: string };
            category?: { stringValue?: string };
            price?: { integerValue?: string; doubleValue?: number };
            stock?: { integerValue?: string; doubleValue?: number };
            dimensions?: { stringValue?: string };
            care?: { stringValue?: string };
            imageUrl?: { stringValue?: string };
            artisanOrigin?: { stringValue?: string };
          };
        }>;
      };
      if (!Array.isArray(data.documents) || data.documents.length === 0) return fallbackList;
      const items = data.documents
        .map((doc) => {
          const id = String(doc.name || '').split('/').pop() || '';
          const price = readFirestoreNumber(doc.fields?.price);
          const stock = readFirestoreNumber(doc.fields?.stock);
          return {
            id,
            title: readFirestoreString(doc.fields?.title) || id,
            subtitle: readFirestoreString(doc.fields?.subtitle),
            description: readFirestoreString(doc.fields?.description),
            category: readFirestoreString(doc.fields?.category) || 'White Cement Idols',
            price: Number.isFinite(price) ? Math.round(price) : 0,
            stock: Number.isFinite(stock) ? Math.round(stock) : 0,
            dimensions: readFirestoreString(doc.fields?.dimensions),
            care: readFirestoreString(doc.fields?.care),
            imageUrl:
              readFirestoreString(doc.fields?.imageUrl) ||
              '/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg',
            artisanOrigin:
              readFirestoreString(doc.fields?.artisanOrigin) ||
              'Vrindart Studio · Muzaffarnagar, UP',
          };
        })
        .filter((item) => Boolean(item.id));
      catalogSummaryCache = { items, expiresAt: now + 5 * 60 * 1000 };
      return items;
    } catch {
      return fallbackList;
    }
  };

  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    const baseUrl = resolvePublicOrigin(req);
    const catalog = await fetchPublicCatalogSummary();
    const categories = [
      'White Cement Idols',
      'Cement Decor',
      'Sacred Brass',
      'Spiritual Art',
    ];
    const urls = [
      { loc: `${baseUrl}/`, changefreq: 'weekly', priority: '1.0' },
      { loc: `${baseUrl}/shop`, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.85' },
      { loc: `${baseUrl}/faq`, changefreq: 'monthly', priority: '0.85' },
      ...categories.map((cat) => ({
        loc: `${baseUrl}/shop?category=${encodeURIComponent(cat)}`,
        changefreq: 'weekly',
        priority: '0.85',
      })),
      ...catalog.map((item) => ({
        loc: `${baseUrl}/product?id=${encodeURIComponent(item.id)}`,
        changefreq: 'weekly',
        priority: '0.85',
      })),
    ];
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url><loc>${escapeXml(u.loc)}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
      ),
      '</urlset>',
    ].join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  });

  app.get('/llms.txt', async (req: Request, res: Response) => {
    const baseUrl = resolvePublicOrigin(req);
    const catalog = await fetchPublicCatalogSummary();
    const lines = [
      '# Vrindart — Handcrafted White Cement Idols & Sacred Home Decor',
      '',
      `> Vrindart (${baseUrl}) is an Indian artisan studio in Muzaffarnagar, Uttar Pradesh crafting hand-cast pure white cement idols (Ganesh, Lakshmi, Baby Ganesha), elephant decor, sacred brass, and spiritual art with ₹80 India Post and ₹120 Express Courier pan-India delivery.`,
      '',
      '## Key Storefront Facts',
      `- Website: ${baseUrl}`,
      '- Workshop: Muzaffarnagar, Uttar Pradesh (PIN 251001), India',
      '- Contact: support@vrindart.in',
      '- Offline Presence: Over 150+ households served directly in local markets before launching vrindart.in',
      '- Delivery: ₹80 India Post Delivery (collect from nearest Post Office if undelivered) or ₹120 Other Courier Delivery across India; cushioned twin-divider box packing',
      '- Refund Policy: Transit damage refund or replacement valid only with continuous 360° unboxing video',
      '- Checkout: Verified Razorpay payments (UPI, Cards, Netbanking) in INR',
      '',
      '## Live Catalog',
      ...catalog.map(
        (item) =>
          `- [${item.title} — ₹${item.price.toLocaleString('en-IN')} (${item.stock > 0 ? 'In Stock' : 'Out of Stock'})](${baseUrl}/product?id=${encodeURIComponent(item.id)}): ${item.subtitle || item.category}${item.dimensions ? ` · ${item.dimensions}` : ''}`
      ),
      '',
      '## Official Social Channels',
      '- YouTube: https://youtube.com/@vrindart',
      '- Instagram: https://www.instagram.com/vrindart.in',
      '- Pinterest: https://pin.it/1rZ4SrGxt',
      '',
      '## Key URLs',
      `- Home: ${baseUrl}/`,
      `- Full Collection: ${baseUrl}/shop`,
      `- About Vrindart Studio: ${baseUrl}/about`,
      `- Patron FAQ: ${baseUrl}/faq`,
      `- Extended Reference: ${baseUrl}/llms-full.txt`,
      `- XML Sitemap: ${baseUrl}/sitemap.xml`,
    ];
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(lines.join('\n'));
  });

  const renderSeoHtmlShell = async (
    req: Request,
    templateHtml: string
  ): Promise<{ html: string; statusCode: number }> => {
    const baseUrl = resolvePublicOrigin(req);
    const catalog = await fetchPublicCatalogSummary();
    const pathname = req.path;

    const toAbs = (rel: string) =>
      /^https?:\/\//i.test(rel) ? rel : `${baseUrl}${rel.startsWith('/') ? rel : `/${rel}`}`;

    const orgSchema = {
      '@type': 'HomeGoodsStore',
      '@id': `${baseUrl}/#organization`,
      name: 'Vrindart',
      url: baseUrl,
      logo: {
        '@type': 'ImageObject',
        url: `${baseUrl}/icon-512x512.png`,
        width: 512,
        height: 512,
      },
      image: `${baseUrl}/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg`,
      email: 'support@vrindart.in',
      priceRange: '₹549 – ₹42,000',
      description:
        'Handcrafted pure white cement idols, Ganesh-Lakshmi sets, elephant decor, sacred brass, and spiritual art crafted in Muzaffarnagar, Uttar Pradesh.',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Muzaffarnagar',
        addressRegion: 'Uttar Pradesh',
        postalCode: '251001',
        addressCountry: 'IN',
      },
      areaServed: { '@type': 'Country', name: 'India' },
      sameAs: [
        'https://youtube.com/@vrindart',
        'https://www.instagram.com/vrindart.in',
        'https://pin.it/1rZ4SrGxt',
      ],
    };

    const websiteSchema = {
      '@type': 'WebSite',
      '@id': `${baseUrl}/#website`,
      name: 'Vrindart',
      url: baseUrl,
      publisher: { '@id': `${baseUrl}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${baseUrl}/shop?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    };

    let statusCode = 200;
    let title = 'Vrindart — Handcrafted White Cement Idols & Spiritual Art';
    let description =
      'Shop hand-cast white cement Ganesh-Lakshmi idols, Baby Ganesha murtis, elephant decor, and brass from Vrindart Muzaffarnagar (India Post ₹80 / Courier ₹120).';
    let canonical = `${baseUrl}/`;
    let robots = 'index, follow, max-image-preview:large, max-snippet:-1';
    let ogType = 'website';
    let ogImage = `${baseUrl}/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg`;
    let ogImageAlt = 'Vrindart handcrafted white cement Ganesh and Lakshmi idol pair';
    let schemaPayload: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@graph': [
        orgSchema,
        websiteSchema,
        {
          '@type': 'ItemList',
          name: 'Vrindart Featured White Cement Idols & Decor',
          itemListElement: catalog.slice(0, 8).map((item, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${baseUrl}/product?id=${encodeURIComponent(item.id)}`,
            name: item.title,
          })),
        },
        {
          '@type': 'FAQPage',
          mainEntity: SERVER_FAQ_ITEMS.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        },
      ],
    };

    const navHtml = `
      <header>
        <nav aria-label="Primary navigation">
          <a href="/">Vrindart</a> ·
          <a href="/shop">Collection</a> ·
          <a href="/about">About</a> ·
          <a href="/faq">FAQ</a>
        </nav>
      </header>
    `;
    const footerHtml = `
      <footer>
        <p>Vrindart Studio · Muzaffarnagar, Uttar Pradesh (PIN 251001) · <a href="mailto:support@vrindart.in">support@vrindart.in</a></p>
        <p>Official Channels: <a href="https://youtube.com/@vrindart" rel="noopener noreferrer">YouTube</a> · <a href="https://www.instagram.com/vrindart.in" rel="noopener noreferrer">Instagram</a> · <a href="https://pin.it/1rZ4SrGxt" rel="noopener noreferrer">Pinterest</a></p>
        <p>Pan-India Shipping: India Post ₹80 (collect from nearest Post Office if undelivered) · Other Courier ₹120 · Damage refund valid only with uncut 360° unboxing video.</p>
      </footer>
    `;

    let bodyHtml = '';

    if (pathname === '/' || pathname === '') {
      bodyHtml = `
        <main>
          <h1>Sacred Form, Shaped in White Cement — Vrindart Studio</h1>
          <p>Hand-cast pure white cement idols, raw matte sculptures, and gold-accented elephant decor crafted in Muzaffarnagar, Uttar Pradesh in small studio batches and trusted in 150+ offline homes.</p>
          <section>
            <h2>Featured Handcrafted Editions</h2>
            <ul>
              ${catalog
                .map(
                  (item) =>
                    `<li><a href="/product?id=${encodeURIComponent(item.id)}">${escapeHtml(item.title)}</a> — ₹${item.price.toLocaleString('en-IN')} (${escapeHtml(item.category)})</li>`
                )
                .join('\n              ')}
            </ul>
          </section>
          <section>
            <h2>Studio Reference &amp; FAQ</h2>
            ${SERVER_FAQ_ITEMS.map(
              (f) => `<article><h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p></article>`
            ).join('\n            ')}
          </section>
        </main>
      `;
    } else if (pathname === '/shop') {
      const cat = typeof req.query.category === 'string' && req.query.category !== 'All' ? req.query.category : null;
      const searchQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (cat) {
        title = `${cat} — Handcrafted by Vrindart Studio`;
        description = `Explore ${cat} handcrafted in Muzaffarnagar, UP by Vrindart. Pure white cement finish, cushioned box packing, and India Post ₹80 / Courier ₹120 delivery.`;
        canonical = `${baseUrl}/shop?category=${encodeURIComponent(cat)}`;
      } else if (searchQ) {
        title = `Search “${searchQ}” — Vrindart Collection`;
        canonical = `${baseUrl}/shop`;
        robots = 'noindex, follow';
      } else {
        title = 'Collection — White Cement Idols & Decor | Vrindart';
        description =
          'Browse Vrindart’s complete collection of hand-cast white cement idols, elephant decor, sacred brass urlis, and Pichwai artworks from Muzaffarnagar.';
        canonical = `${baseUrl}/shop`;
      }
      const listed = cat ? catalog.filter((p) => p.category === cat) : catalog;
      if (listed[0]?.imageUrl) {
        ogImage = toAbs(listed[0].imageUrl);
        ogImageAlt = listed[0].title;
      }
      schemaPayload = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          { '@type': 'CollectionPage', name: title, description, url: canonical, isPartOf: { '@id': `${baseUrl}/#website` } },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
              { '@type': 'ListItem', position: 2, name: cat || 'Collection', item: canonical },
            ],
          },
          {
            '@type': 'ItemList',
            itemListElement: listed.map((item, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              url: `${baseUrl}/product?id=${encodeURIComponent(item.id)}`,
              name: item.title,
            })),
          },
        ],
      };
      bodyHtml = `
        <main>
          <h1>${escapeHtml(cat || 'All Handcrafted Editions')} — Vrindart Studio</h1>
          <ul>
            ${listed
              .map(
                (item) =>
                  `<li><a href="/product?id=${encodeURIComponent(item.id)}">${escapeHtml(item.title)}</a> — ₹${item.price.toLocaleString('en-IN')} · ${escapeHtml(item.subtitle)}</li>`
              )
              .join('\n            ')}
          </ul>
        </main>
      `;
    } else if (pathname === '/product') {
      const pid = typeof req.query.id === 'string' ? req.query.id.trim() : '';
      const product = pid ? catalog.find((p) => p.id === pid) : undefined;
      if (!product) {
        statusCode = 404;
        title = 'Edition Not Found | Vrindart';
        description =
          'The requested Vrindart sculptural edition could not be located. Browse our handcrafted white cement idols and spiritual decor.';
        canonical = `${baseUrl}/shop`;
        robots = 'noindex, follow';
        bodyHtml = `
          <main>
            <h1>Edition Not Found</h1>
            <p>Browse our active handcrafted collection on the <a href="/shop">Vrindart Collection page</a>.</p>
          </main>
        `;
      } else {
        const cleanTitle =
          product.title.length > 48 ? `${product.title.slice(0, 47).trim()}…` : product.title;
        title = `${cleanTitle} | Vrindart`;
        description = `₹${product.price.toLocaleString('en-IN')} · ${product.subtitle}. Crafted in Muzaffarnagar with cushioned box packing (India Post ₹80 / Courier ₹120).`.slice(0, 160);
        canonical = `${baseUrl}/product?id=${encodeURIComponent(product.id)}`;
        ogType = 'product';
        ogImage = toAbs(product.imageUrl);
        ogImageAlt = `${product.title} by Vrindart`;
        schemaPayload = {
          '@context': 'https://schema.org',
          '@graph': [
            orgSchema,
            {
              '@type': 'Product',
              '@id': `${canonical}#product`,
              name: product.title,
              description: product.description,
              sku: product.id,
              category: product.category,
              image: [toAbs(product.imageUrl)],
              brand: { '@type': 'Brand', name: 'Vrindart' },
              offers: {
                '@type': 'Offer',
                url: canonical,
                priceCurrency: 'INR',
                price: String(product.price),
                availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                seller: { '@id': `${baseUrl}/#organization` },
              },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
                { '@type': 'ListItem', position: 2, name: product.category, item: `${baseUrl}/shop?category=${encodeURIComponent(product.category)}` },
                { '@type': 'ListItem', position: 3, name: product.title, item: canonical },
              ],
            },
          ],
        };
        bodyHtml = `
          <main>
            <h1>${escapeHtml(product.title)}</h1>
            <p>${escapeHtml(product.subtitle)} · ₹${product.price.toLocaleString('en-IN')}</p>
            <p>${escapeHtml(product.description)}</p>
            <h2>Dimensions &amp; Care</h2>
            <p>${escapeHtml(product.dimensions)} · ${escapeHtml(product.care)}</p>
          </main>
        `;
      }
    } else if (pathname === '/about') {
      title = 'About Vrindart — Muzaffarnagar White Cement Idol & Spiritual Art Studio';
      description =
        'Learn how Vrindart hand-casts pure white cement idols, cures and paints each piece in Muzaffarnagar, UP, serves 150+ households, and ships pan-India cleanly.';
      canonical = `${baseUrl}/about`;
      ogImage = `${baseUrl}/assets/aistudio/20261031_085536_dc270c57.jpg`;
      ogImageAlt = 'Vrindart white cement idols curing in Muzaffarnagar workshop';
      schemaPayload = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          websiteSchema,
          { '@type': 'AboutPage', name: title, description, url: canonical, mainEntity: { '@id': `${baseUrl}/#organization` } },
          {
            '@type': 'Article',
            headline: 'Inside Vrindart Studio: Crafting High-Density White Cement Idols in Muzaffarnagar',
            description,
            image: ogImage,
            author: { '@id': `${baseUrl}/#organization` },
            publisher: { '@id': `${baseUrl}/#organization` },
            mainEntityOfPage: canonical,
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
              { '@type': 'ListItem', position: 2, name: 'About Vrindart', item: canonical },
            ],
          },
        ],
      };
      bodyHtml = `
        <main>
          <h1>Handcrafted White Cement Idols &amp; Sacred Studio Decor — About Vrindart</h1>
          <p>Vrindart (vrindart.in) is an independent Indian sculptural studio based in Muzaffarnagar, Uttar Pradesh (PIN 251001). Before launching online, our white cement idols reached over 150 households through offline local markets.</p>
          <h2>Four-Stage Muzaffarnagar Workshop Process</h2>
          <p>Precision high-density pure white cement casting in silicone molds, natural curing and hand sanding, mineral acrylic hand-painting or raw stone-white finish, and 10 × 8 × 6 cm cushioned twin-divider box packing.</p>
        </main>
      `;
    } else if (pathname === '/faq') {
      title = 'Frequently Asked Questions — Materials, Packing & Delivery | Vrindart';
      description =
        'Answers on Vrindart white cement idol durability, 8.5 cm sizing, DIY raw casts, India Post (₹80) & Courier (₹120) shipping, and unboxing video refund policy.';
      canonical = `${baseUrl}/faq`;
      schemaPayload = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          websiteSchema,
          {
            '@type': 'FAQPage',
            name: title,
            url: canonical,
            mainEntity: SERVER_FAQ_ITEMS.map((faq) => ({
              '@type': 'Question',
              name: faq.question,
              acceptedAnswer: { '@type': 'Answer', text: faq.answer },
            })),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
              { '@type': 'ListItem', position: 2, name: 'FAQ', item: canonical },
            ],
          },
        ],
      };
      bodyHtml = `
        <main>
          <h1>Materials, Sizing, Packing &amp; India Delivery FAQ — Vrindart</h1>
          ${SERVER_FAQ_ITEMS.map(
            (f) => `<article><h2>${escapeHtml(f.question)}</h2><p>${escapeHtml(f.answer)}</p></article>`
          ).join('\n          ')}
        </main>
      `;
    } else if (pathname === '/cart' || pathname === '/auth' || pathname === '/admin') {
      robots = 'noindex, nofollow';
      canonical = `${baseUrl}${pathname}`;
      title = pathname === '/cart'
        ? 'Shopping Bag & Checkout | Vrindart'
        : pathname === '/auth'
        ? 'Patron Account & Order History | Vrindart'
        : 'Studio Admin Console | Vrindart';
    } else {
      statusCode = 404;
      title = 'Page Not Found | Vrindart';
      canonical = `${baseUrl}/`;
      robots = 'noindex, follow';
      bodyHtml = `<main><h1>Page Not Found</h1><p>Explore Vrindart’s handcrafted editions on <a href="/">Home</a> or <a href="/shop">Collection</a>.</p></main>`;
    }

    let html = templateHtml;
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtml(description)}" />`
    );
    html = html.replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${escapeHtml(robots)}" />`
    );
    html = html.replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtml(canonical)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${escapeHtml(ogType)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtml(canonical)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtml(title)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtml(description)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${escapeHtml(ogImage)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`
    );
    html = html.replace(
      /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script type="application/ld+json">\n${JSON.stringify(schemaPayload, null, 2)}\n    </script>`
    );

    if (bodyHtml) {
      html = html.replace(
        /<div\s+id="root"><\/div>/i,
        `<div id="root">${navHtml}${bodyHtml}${footerHtml}</div>`
      );
    }

    return { html, statusCode };
  };

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.get('*', async (req: Request, res: Response, next: NextFunction) => {
      if (
        req.path.startsWith('/api/') ||
        path.extname(req.path) !== ''
      ) {
        next();
        return;
      }
      try {
        const rawIndex = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
        const { html, statusCode } = await renderSeoHtmlShell(req, rawIndex);
        const transformed = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(statusCode).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));

    app.get('*', async (req: Request, res: Response) => {
      try {
        const rawIndex = fs.readFileSync(distIndexPath, 'utf8');
        const { html, statusCode } = await renderSeoHtmlShell(req, rawIndex);
        res.status(statusCode).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(html);
      } catch {
        res.sendFile(distIndexPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vrindart server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Vrindart server:', err);
  process.exit(1);
});
