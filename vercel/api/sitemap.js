import { SEED_CATALOG_FALLBACK } from './_security.js';

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'ageless-keyword-v4cnq';
const FIREBASE_DATABASE_ID =
  process.env.FIREBASE_DATABASE_ID || 'ai-studio-203e84fb-1a9f-4757-9e79-51a55c3a5d7e';

const CATEGORIES = [
  'White Cement Idols',
  'Cement Decor',
  'Sacred Brass',
  'Spiritual Art',
];

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function fetchLiveProductIds() {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/products?pageSize=200`;
    const resp = await fetch(url);
    if (!resp.ok) return Object.keys(SEED_CATALOG_FALLBACK);
    const data = await resp.json();
    if (!Array.isArray(data.documents) || data.documents.length === 0) {
      return Object.keys(SEED_CATALOG_FALLBACK);
    }
    return data.documents
      .map((doc) => String(doc.name || '').split('/').pop())
      .filter(Boolean);
  } catch {
    return Object.keys(SEED_CATALOG_FALLBACK);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).send('Method not allowed');
  }

  const host = (req.headers['x-forwarded-host'] || req.headers.host || 'vrindart.in')
    .toString()
    .split(',')[0]
    .trim();
  const proto = (req.headers['x-forwarded-proto'] || 'https').toString().split(',')[0].trim();
  const baseUrl = host.includes('vrindart.in') ? 'https://vrindart.in' : `${proto}://${host}`;

  const productIds = await fetchLiveProductIds();
  const urls = [
    { loc: `${baseUrl}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${baseUrl}/shop`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.85' },
    { loc: `${baseUrl}/faq`, changefreq: 'monthly', priority: '0.85' },
    ...CATEGORIES.map((cat) => ({
      loc: `${baseUrl}/shop?category=${encodeURIComponent(cat)}`,
      changefreq: 'weekly',
      priority: '0.85',
    })),
    ...productIds.map((id) => ({
      loc: `${baseUrl}/product?id=${encodeURIComponent(id)}`,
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
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  return res.status(200).send(xml);
}
