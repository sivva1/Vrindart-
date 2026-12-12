import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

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
  expiresAt: number;
}
const sandboxOrders = new Map<string, SandboxOrderEntry>();

function trackSandboxOrder(
  orderId: string,
  uid: string,
  amountPaise: number,
  subtotalINR: number,
  shippingINR: number,
  shippingMethod: ShippingMethod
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
    expiresAt: now + 60 * 60 * 1000,
  });
}

const SEED_CATALOG_FALLBACK: Record<string, { price: number; stock: number }> = {
  'white-cement-ganesh-lakshmi-set': { price: 1299, stock: 24 },
  'white-cement-baby-ganesha-idol': { price: 699, stock: 30 },
  'raw-white-cement-lakshmi-idol': { price: 549, stock: 18 },
  'white-cement-mother-calf-elephants': { price: 1499, stock: 12 },
  'white-cement-royal-elephant-zari': { price: 899, stock: 15 },
  'festive-altar-ganesh-lakshmi-trio': { price: 1399, stock: 10 },
  'padma-hammered-brass-urli': { price: 16500, stock: 9 },
  'kamal-sarovar-pichwai-edition': { price: 42000, stock: 4 },
};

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
      res.status(403).json({ error: 'Verified email required before placing an order.' });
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

async function createServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(enforceConnectionSecurity);
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', rateLimitApi, applyStrictCors);

  const cleanEnv = (val?: string) =>
    (val || '').replace(/[\r\n]/g, '').trim().replace(/^["']|["']$/g, '').trim();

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

  app.post('/api/create-order', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid request payload.' });
        return;
      }
      const { items, shippingMethod: rawShippingMethod, turnstileToken } = body as {
        items?: unknown;
        shippingMethod?: unknown;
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

      const { subtotal, shipping, shippingMethod, total } = await computeVerifiedTotalINR(
        items,
        rawShippingMethod
      );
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
        });
        return;
      }

      // Preview Sandbox Checkout fallback when RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not yet configured
      const sandboxOrderId = `order_vrd_${crypto.randomBytes(6).toString('hex')}`;
      const sandboxPaymentId = `pay_vrd_${crypto.randomBytes(6).toString('hex')}`;
      const sandboxSignature = crypto
        .createHmac('sha256', SANDBOX_SIGNING_SECRET)
        .update(`${sandboxOrderId}|${sandboxPaymentId}`)
        .digest('hex');

      trackSandboxOrder(sandboxOrderId, req.authUser!.uid, amountPaise, subtotal, shipping, shippingMethod);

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
      } = body as {
        razorpay_order_id?: unknown;
        razorpay_payment_id?: unknown;
        razorpay_signature?: unknown;
        mode?: unknown;
        items?: unknown;
        shippingMethod?: unknown;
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

      if (items !== undefined) {
        const computed = await computeVerifiedTotalINR(items, resolvedShipping);
        verifiedAmountINR = computed.total;
        verifiedSubtotalINR = computed.subtotal;
        verifiedShippingINR = computed.shipping;
        verifiedShippingMethod = computed.shippingMethod;
        verifiedItems = computed.items;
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
          notes?: { uid?: string; shippingMethod?: string };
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

  interface PublicCatalogItem {
    id: string;
    title: string;
    subtitle: string;
    category: string;
    price: number;
    stock: number;
    dimensions: string;
  }

  const fetchPublicCatalogSummary = async (): Promise<PublicCatalogItem[]> => {
    const fallbackList: PublicCatalogItem[] = Object.entries(SEED_CATALOG_FALLBACK).map(
      ([id, meta]) => ({
        id,
        title: id.replace(/-/g, ' '),
        subtitle: 'Handcrafted Vrindart studio edition',
        category: 'White Cement Idols',
        price: meta.price,
        stock: meta.stock,
        dimensions: 'Studio handcrafted dimensions',
      })
    );
    if (!firebaseConfig?.projectId) return fallbackList;
    try {
      const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
      const listUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/products?pageSize=200`;
      const resp = await fetch(listUrl);
      if (!resp.ok) return fallbackList;
      const data = (await resp.json()) as {
        documents?: Array<{
          name?: string;
          fields?: {
            title?: { stringValue?: string };
            subtitle?: { stringValue?: string };
            category?: { stringValue?: string };
            price?: { integerValue?: string; doubleValue?: number };
            stock?: { integerValue?: string; doubleValue?: number };
            dimensions?: { stringValue?: string };
          };
        }>;
      };
      if (!Array.isArray(data.documents) || data.documents.length === 0) return fallbackList;
      return data.documents
        .map((doc) => {
          const id = String(doc.name || '').split('/').pop() || '';
          const price = readFirestoreNumber(doc.fields?.price);
          const stock = readFirestoreNumber(doc.fields?.stock);
          return {
            id,
            title: readFirestoreString(doc.fields?.title) || id,
            subtitle: readFirestoreString(doc.fields?.subtitle),
            category: readFirestoreString(doc.fields?.category) || 'White Cement Idols',
            price: Number.isFinite(price) ? Math.round(price) : 0,
            stock: Number.isFinite(stock) ? Math.round(stock) : 0,
            dimensions: readFirestoreString(doc.fields?.dimensions),
          };
        })
        .filter((item) => Boolean(item.id));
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
    const hasLiveTitles = catalog.some((c) => c.title.includes(' '));
    if (!hasLiveTitles) {
      const staticLlmsPath = path.resolve(__dirname, 'public', 'llms.txt');
      if (fs.existsSync(staticLlmsPath)) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.sendFile(staticLlmsPath);
        return;
      }
    }
    const lines = [
      '# Vrindart — Handcrafted White Cement Idols & Sacred Home Decor',
      '',
      `> Vrindart (${baseUrl}) is an Indian artisan studio in Muzaffarnagar, Uttar Pradesh crafting hand-cast pure white cement idols (Ganesh, Lakshmi, Baby Ganesha), elephant decor, sacred brass, and spiritual art with ₹80 India Post and ₹120 Express Courier pan-India delivery.`,
      '',
      '## Key Storefront Facts',
      `- Website: ${baseUrl}`,
      '- Workshop: Muzaffarnagar, Uttar Pradesh (PIN 251001), India',
      '- Contact: vrindart7@gmail.com',
      '- Delivery: ₹80 India Post Delivery or ₹120 Other Courier Delivery across India; cushioned twin-divider box packing',
      '- Checkout: Verified Razorpay payments (UPI, Cards, Netbanking) in INR',
      '',
      '## Live Catalog',
      ...catalog.map(
        (item) =>
          `- [${item.title} — ₹${item.price.toLocaleString('en-IN')} (${item.stock > 0 ? 'In Stock' : 'Out of Stock'})](${baseUrl}/product?id=${encodeURIComponent(item.id)}): ${item.subtitle || item.category}${item.dimensions ? ` · ${item.dimensions}` : ''}`
      ),
      '',
      '## Key URLs',
      `- Home: ${baseUrl}/`,
      `- Full Collection: ${baseUrl}/shop`,
      `- Extended Reference: ${baseUrl}/llms-full.txt`,
      `- XML Sitemap: ${baseUrl}/sitemap.xml`,
    ];
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(lines.join('\n'));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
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
