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

function applyStrictCors(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();

  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = '';
    }
    const isSameHost = Boolean(hostHeader && originHost === hostHeader);
    if (allowedOrigins.has(origin) || isSameHost) {
      res.setHeader('Access-Control-Allow-Origin', origin);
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

async function fetchAuthoritativeProduct(productId: string): Promise<{ price: number; stock: number } | null> {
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
    };
  };
  const price = readFirestoreNumber(docData.fields?.price);
  const stock = readFirestoreNumber(docData.fields?.stock);
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(stock) || stock < 0) {
    throw new Error('Catalog product metadata is invalid.');
  }
  return { price, stock };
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
  items: unknown
): Promise<{ items: CartItemPayload[]; subtotal: number; shipping: number; total: number }> {
  if (!Array.isArray(items) || items.length === 0 || items.length > 25) {
    throw new Error('Cart must contain between 1 and 25 items.');
  }

  let emptyCatalogChecked: boolean | null = null;

  const sanitized: CartItemPayload[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid cart item entry.');
    }
    const raw = item as Record<string, unknown>;
    const productId = typeof raw.productId === 'string' ? raw.productId.trim() : '';
    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    const qty = Number(raw.qty);

    if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
      throw new Error('Invalid product identifier.');
    }
    if (!title || title.length > 140) {
      throw new Error('Invalid product title.');
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new Error('Item quantity must be between 1 and 99.');
    }

    let authoritative = await fetchAuthoritativeProduct(productId);
    if (!authoritative) {
      if (emptyCatalogChecked === null) {
        emptyCatalogChecked = await isFirestoreCatalogEmpty();
      }
      if (emptyCatalogChecked && SEED_CATALOG_FALLBACK[productId]) {
        authoritative = SEED_CATALOG_FALLBACK[productId];
      } else {
        throw new Error(`Product "${title}" is no longer available in the catalog.`);
      }
    }

    if (authoritative.stock <= 0) {
      throw new Error(`"${title}" is currently out of stock.`);
    }
    if (qty > authoritative.stock) {
      throw new Error(`Only ${authoritative.stock} unit(s) of "${title}" are currently in stock.`);
    }

    sanitized.push({
      productId,
      title,
      qty,
      price: Math.round(authoritative.price),
    });
  }

  const subtotal = sanitized.reduce((sum, entry) => sum + entry.price * entry.qty, 0);
  const shipping = 0;
  const total = subtotal;
  return { items: sanitized, subtotal, shipping, total };
}

async function createServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', applyStrictCors);

  const cleanEnv = (val?: string) =>
    (val || '').replace(/[\r\n]/g, '').trim().replace(/^["']|["']$/g, '').trim();

  app.get('/api/config', (_req: Request, res: Response) => {
    const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID) || null;
    const hasSecret = Boolean(cleanEnv(process.env.RAZORPAY_KEY_SECRET));
    res.json({
      brandDomain: 'vrindart.in',
      atelierLocation: 'Muzaffarnagar, Uttar Pradesh',
      razorpayConfigured: Boolean(keyId && hasSecret),
      razorpayMode: keyId?.startsWith('rzp_live_') ? 'live' : keyId ? 'test' : 'sandbox',
      razorpayKeyId: keyId,
      currency: 'INR',
      freeShippingThresholdINR: 0,
    });
  });

  app.post('/api/create-order', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { items } = req.body as { items?: unknown };
      const { subtotal, shipping, total } = await computeVerifiedTotalINR(items);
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
            },
          }),
        });

        if (!rzpResp.ok) {
          const errText = await rzpResp.text();
          const keyHint = `${keyId.slice(0, 14)}... (len ${keyId.length})`;
          const secretHint = keySecret.startsWith('rzp_')
            ? 'RAZORPAY_KEY_SECRET appears to contain a Key ID (starts with rzp_) instead of the Secret'
            : `secret len ${keySecret.length}`;
          res.status(502).json({
            error: `Razorpay order creation failed [${keyHint}, ${secretHint}]: ${errText}`,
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

      res.json({
        mode: 'razorpay_test',
        orderId: sandboxOrderId,
        previewPaymentId: sandboxPaymentId,
        previewSignature: sandboxSignature,
        amount: amountPaise,
        amountINR: total,
        subtotalINR: subtotal,
        shippingINR: shipping,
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
      const body = req.body as {
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
        mode?: string;
      };

      const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
      const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
      const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

      if (!orderId || !paymentId || !signature) {
        res.status(400).json({ error: 'Missing Razorpay verification parameters.' });
        return;
      }

      const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID);
      const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
      const liveConfigured = Boolean(keyId && keySecret);

      if (liveConfigured && body.mode === 'razorpay_test') {
        res.status(400).json({ verified: false, error: 'Live Razorpay verification is enforced.' });
        return;
      }

      const secretToUse = liveConfigured ? (keySecret as string) : SANDBOX_SIGNING_SECRET;

      const expectedSignature = crypto
        .createHmac('sha256', secretToUse)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(signature, 'utf8');
      const expBuf = Buffer.from(expectedSignature, 'utf8');

      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.status(400).json({ verified: false, error: 'Payment signature verification failed.' });
        return;
      }

      res.json({
        verified: true,
        paymentStatus: 'verified',
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: signature,
        verifiedByUid: req.authUser?.uid,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment verification failed.';
      res.status(400).json({ verified: false, error: message });
    }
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
