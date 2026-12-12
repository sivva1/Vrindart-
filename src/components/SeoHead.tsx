import { useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';

export const VRINDART_FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: 'What material are Vrindart idols and decor figurines made from?',
    answer:
      'Vrindart idols and decor pieces are poured in small batches using high-density pure white cement inside precision silicone molds at our Muzaffarnagar, Uttar Pradesh studio. They are naturally cured for crisp facial detailing and chip resistance, then finished either in raw matte stone-white or hand-painted with sealed mineral acrylics and antique gold accents.',
  },
  {
    question: 'How tall are the standard White Cement Ganesh & Lakshmi idols?',
    answer:
      'Our signature White Cement Ganesh & Lakshmi sets and Baby Ganesha editions stand 8.5 cm tall, proportioned cleanly for compact home mandirs, work desks, car dashboards, and festive gifting shelves.',
  },
  {
    question: 'How does Vrindart pack fragile white cement murtis for shipping across India?',
    answer:
      'Every idol pair ships inside a dedicated 10 × 8 × 6 cm cushioned twin-divider box with individual bubble compartments protecting each crown, trunk, and lotus pedestal throughout transit.',
  },
  {
    question: 'What are the delivery charges, transit times, and damage refund policy?',
    answer:
      'Vrindart offers two pan-India delivery options from Muzaffarnagar (251001): India Post Registered Parcel for ₹80 (3–12+ business days by region; if doorstep delivery is missed or unavailable, collect from your nearest Post Office) or Other Courier Delivery for ₹120 (2–9+ business days). Claims for transit damage refunds or replacements are valid ONLY with a continuous, uncut 360-degree unboxing video starting from the sealed parcel.',
  },
  {
    question: 'Can I buy unpainted white cement idols for DIY painting?',
    answer:
      'Yes. Our Matte Raw White Cement Lakshmi Idol is cast in pure unpigmented stone-white cement without surface paint, making it ideal both for minimalist interiors and custom home painting.',
  },
];

const DEFAULT_OG_IMAGE = '/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg';
const BRAND_LOGO = '/assets/aistudio/file_0000000063288210ab1ff6f288beb711_70a89aad.png';

function toAbsoluteUrl(origin: string, maybeRelative: string): string {
  if (!maybeRelative) return `${origin}${DEFAULT_OG_IMAGE}`;
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  const normalized = maybeRelative.startsWith('/') ? maybeRelative : `/${maybeRelative}`;
  return `${origin}${normalized}`;
}

function inferMaterial(product: Product): string {
  switch (product.category) {
    case 'White Cement Idols':
    case 'Cement Decor':
      return 'Pure High-Density White Cement';
    case 'Sacred Brass':
      return 'Hand-Hammered Solid Antique Brass';
    case 'Makrana Stone':
      return 'Makrana Marble Stone';
    case 'Spiritual Art':
      return 'Natural Mineral Pigments & 24k Gold Leaf on Vasli';
    case 'Ritual Vessels':
      return 'Handcrafted Brass & Stone';
    default:
      return 'Handcrafted Artisan Material';
  }
}

function upsertMetaTag(
  attr: 'name' | 'property',
  key: string,
  content: string | null
): void {
  const selector = `meta[${attr}="${key}"]`;
  const existing = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!content) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    existing.content = content;
    return;
  }
  const meta = document.createElement('meta');
  meta.setAttribute(attr, key);
  meta.content = content;
  document.head.appendChild(meta);
}

function upsertCanonicalLink(href: string): void {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

function upsertJsonLdScript(payload: Record<string, unknown> | null): void {
  const scriptId = 'vrindart-dynamic-ldjson';
  const existing = document.getElementById(scriptId);
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  const script = (existing as HTMLScriptElement | null) || document.createElement('script');
  script.id = scriptId;
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(payload);
  if (!existing) {
    document.head.appendChild(script);
  }
}

export function SeoHead() {
  const { route, products, reviews, reviewStatsByProduct } = useStore();

  useEffect(() => {
    const origin = window.location.origin;
    const baseCanonical = `${origin}${window.location.pathname}`;
    const logoUrl = toAbsoluteUrl(origin, BRAND_LOGO);
    const defaultImageUrl = toAbsoluteUrl(origin, DEFAULT_OG_IMAGE);

    const orgSchema = {
      '@type': 'HomeGoodsStore',
      '@id': `${origin}/#organization`,
      name: 'Vrindart',
      url: origin,
      logo: logoUrl,
      image: defaultImageUrl,
      email: 'vrindart7@gmail.com',
      priceRange: '₹₹',
      description:
        'Handcrafted pure white cement idols, Ganesh-Lakshmi sets, cement elephant decor, sacred brass, and spiritual art made in Muzaffarnagar, Uttar Pradesh.',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Muzaffarnagar',
        addressRegion: 'Uttar Pradesh',
        postalCode: '251001',
        addressCountry: 'IN',
      },
      areaServed: {
        '@type': 'Country',
        name: 'India',
      },
    };

    const websiteSchema = {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      name: 'Vrindart',
      url: origin,
      publisher: { '@id': `${origin}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/shop?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    };

    let title = 'Vrindart — Handcrafted White Cement Idols & Spiritual Art';
    let description =
      'Shop hand-cast white cement Ganesh-Lakshmi idols, Baby Ganesha murtis, elephant decor, and brass from Vrindart Muzaffarnagar (India Post ₹80 / Courier ₹120).';
    let canonical = baseCanonical;
    let robots = 'index, follow, max-image-preview:large, max-snippet:-1';
    let ogType = 'website';
    let ogImage = defaultImageUrl;
    let ogImageAlt = 'Vrindart handcrafted white cement Ganesh and Lakshmi idol pair';
    let productPriceMeta: string | null = null;
    let structuredData: Record<string, unknown> | null = null;

    if (route.page === 'home') {
      canonical = `${origin}/`;
      const featured = products.slice(0, 6);
      structuredData = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          websiteSchema,
          {
            '@type': 'ItemList',
            name: 'Vrindart Featured White Cement Idols & Decor',
            itemListElement: featured.map((item, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              url: `${origin}/product?id=${encodeURIComponent(item.id)}`,
              name: item.title,
            })),
          },
          {
            '@type': 'FAQPage',
            mainEntity: VRINDART_FAQ_ITEMS.map((faq) => ({
              '@type': 'Question',
              name: faq.question,
              acceptedAnswer: {
                '@type': 'Answer',
                text: faq.answer,
              },
            })),
          },
        ],
      };
    } else if (route.page === 'shop') {
      const cat = route.category && route.category !== 'All' && route.category !== 'Saved'
        ? route.category
        : null;
      const searchQ = route.q?.trim();

      if (cat) {
        title = `${cat} — Handcrafted by Vrindart Studio`;
        description = `Explore ${cat} handcrafted in Muzaffarnagar, UP by Vrindart. Pure white cement finish, cushioned box packing, and India Post ₹80 / Courier ₹120 delivery.`;
        canonical = `${origin}/shop?category=${encodeURIComponent(cat)}`;
      } else if (searchQ) {
        title = `Search “${searchQ}” — Vrindart Collection`;
        description = `Browse handcrafted white cement idols and spiritual decor matching “${searchQ}” at Vrindart with India Post ₹80 / Courier ₹120 delivery.`;
        canonical = `${origin}/shop`;
        robots = 'noindex, follow';
      } else {
        title = 'Collection — White Cement Idols & Decor | Vrindart';
        description =
          'Browse Vrindart’s complete collection of hand-cast white cement idols, elephant decor, sacred brass urlis, and Pichwai artworks from Muzaffarnagar.';
        canonical = `${origin}/shop`;
      }

      const listed = cat ? products.filter((p) => p.category === cat) : products;
      if (listed[0]?.imageUrl) {
        ogImage = toAbsoluteUrl(origin, listed[0].imageUrl);
        ogImageAlt = listed[0].title;
      }

      structuredData = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          {
            '@type': 'CollectionPage',
            name: title,
            description,
            url: canonical,
            isPartOf: { '@id': `${origin}/#website` },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: cat || 'Collection', item: canonical },
            ],
          },
          {
            '@type': 'ItemList',
            itemListElement: listed.slice(0, 12).map((item, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              url: `${origin}/product?id=${encodeURIComponent(item.id)}`,
              name: item.title,
            })),
          },
        ],
      };
    } else if (route.page === 'product') {
      const product = products.find((p) => p.id === route.id) || products[0];
      if (product) {
        const cleanTitle = product.title.length > 48
          ? `${product.title.slice(0, 47).trim()}…`
          : product.title;
        title = `${cleanTitle} | Vrindart`;
        description = `₹${product.price.toLocaleString('en-IN')} · ${product.subtitle}. Crafted in Muzaffarnagar with cushioned box packing (India Post ₹80 / Courier ₹120).`.slice(
          0,
          160
        );
        canonical = `${origin}/product?id=${encodeURIComponent(product.id)}`;
        ogType = 'product';
        ogImage = toAbsoluteUrl(origin, product.imageUrl);
        ogImageAlt = `${product.title} by Vrindart`;
        productPriceMeta = String(product.price);

        const galleryUrls = (
          product.galleryImages && product.galleryImages.length > 0
            ? product.galleryImages
            : [product.imageUrl]
        ).map((img) => toAbsoluteUrl(origin, img));

        const ratingStats = reviewStatsByProduct[product.id];
        const productReviews = reviews.filter((r) => r.productId === product.id).slice(0, 5);

        const productSchema: Record<string, unknown> = {
          '@type': 'Product',
          '@id': `${canonical}#product`,
          name: product.title,
          description: product.description,
          sku: product.id,
          category: product.category,
          material: inferMaterial(product),
          image: galleryUrls,
          brand: {
            '@type': 'Brand',
            name: 'Vrindart',
          },
          manufacturer: {
            '@type': 'Organization',
            name: product.artisanOrigin || 'Vrindart Studio · Muzaffarnagar, UP',
          },
          offers: {
            '@type': 'Offer',
            url: canonical,
            priceCurrency: 'INR',
            price: String(product.price),
            availability:
              product.stock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@id': `${origin}/#organization` },
            shippingDetails: {
              '@type': 'OfferShippingDetails',
              shippingRate: {
                '@type': 'MonetaryAmount',
                value: '80',
                currency: 'INR',
              },
              shippingDestination: {
                '@type': 'DefinedRegion',
                addressCountry: 'IN',
              },
            },
          },
        };

        if (ratingStats && ratingStats.count > 0) {
          productSchema.aggregateRating = {
            '@type': 'AggregateRating',
            ratingValue: ratingStats.average.toFixed(1),
            reviewCount: String(ratingStats.count),
            bestRating: '5',
            worstRating: '1',
          };
          if (productReviews.length > 0) {
            productSchema.review = productReviews.map((rev) => ({
              '@type': 'Review',
              author: {
                '@type': 'Person',
                name: rev.reviewerName,
              },
              reviewRating: {
                '@type': 'Rating',
                ratingValue: String(rev.rating),
                bestRating: '5',
                worstRating: '1',
              },
              name: rev.title,
              reviewBody: rev.comment,
            }));
          }
        }

        structuredData = {
          '@context': 'https://schema.org',
          '@graph': [
            orgSchema,
            productSchema,
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: product.category,
                  item: `${origin}/shop?category=${encodeURIComponent(product.category)}`,
                },
                { '@type': 'ListItem', position: 3, name: product.title, item: canonical },
              ],
            },
          ],
        };
      }
    } else if (route.page === 'cart') {
      title = 'Shopping Bag & Checkout | Vrindart';
      description = 'Complete your verified Razorpay order with India Post (₹80) or Other Courier (₹120) pan-India delivery from Vrindart Studio.';
      canonical = `${origin}/cart`;
      robots = 'noindex, nofollow';
    } else if (route.page === 'auth') {
      title = 'Patron Account & Order History | Vrindart';
      description = 'Manage your saved shipping address, track handcrafted orders, and rate verified purchases at Vrindart.';
      canonical = `${origin}/auth`;
      robots = 'noindex, nofollow';
    } else if (route.page === 'admin') {
      title = 'Studio Admin Console | Vrindart';
      description = 'Vrindart studio inventory, order fulfillment, and patron review console.';
      canonical = `${origin}/admin`;
      robots = 'noindex, nofollow';
    }

    document.title = title;
    upsertMetaTag('name', 'description', description);
    upsertMetaTag('name', 'robots', robots);
    upsertCanonicalLink(canonical);

    upsertMetaTag('property', 'og:type', ogType);
    upsertMetaTag('property', 'og:site_name', 'Vrindart');
    upsertMetaTag('property', 'og:locale', 'en_IN');
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:url', canonical);
    upsertMetaTag('property', 'og:image', ogImage);
    upsertMetaTag('property', 'og:image:alt', ogImageAlt);

    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);
    upsertMetaTag('name', 'twitter:image', ogImage);

    upsertMetaTag('property', 'product:price:amount', productPriceMeta);
    upsertMetaTag('property', 'product:price:currency', productPriceMeta ? 'INR' : null);

    upsertJsonLdScript(structuredData);
  }, [route, products, reviews, reviewStatsByProduct]);

  return null;
}
