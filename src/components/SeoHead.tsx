import { useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { getProductDiscount } from '../lib/format';
import type { Product } from '../types';

export interface FaqEntry {
  category: string;
  question: string;
  answer: string;
}

export const VRINDART_FAQ_ITEMS: FaqEntry[] = [
  {
    category: 'Materials & Craftsmanship',
    question: 'What material are Vrindart idols and decor figurines made from?',
    answer:
      'Vrindart idols and decor sculptures are cast in small studio batches using high-density pure white cement inside precision silicone molds at our Muzaffarnagar, Uttar Pradesh workshop. Pieces are cured naturally for crisp facial detailing and solid weight, then finished either in raw unpigmented stone-white or hand-painted stroke by stroke using sealed mineral acrylics and antique gold accents.',
  },
  {
    category: 'Materials & Craftsmanship',
    question: 'Are raw unpainted white cement idols available for DIY painting?',
    answer:
      'Yes. Our Matte Raw White Cement Lakshmi Idol (8.5 cm, 195 g) is cast in pure unpigmented stone-white cement without surface paint, making it suitable both for minimalist home altars and personal DIY acrylic painting.',
  },
  {
    category: 'Sizing & Editions',
    question: 'How tall are Vrindart White Cement Ganesh & Lakshmi idols?',
    answer:
      'Our flagship White Cement Ganesh & Lakshmi sets, Baby Ganesha, and Festive Altar editions measure 8.5 cm in height—proportioned thoughtfully for home mandirs, study tables, office desks, car dashboards, and compact festive gifting.',
  },
  {
    category: 'Sizing & Editions',
    question: 'What other spiritual home decor categories does Vrindart offer besides white cement idols?',
    answer:
      'Alongside hand-painted and raw White Cement Idols, Vrindart curates White Cement Elephant Decor pairs with metallic gold accents, hand-forged antique Sacred Brass urlis, and mineral-pigment 24k gold-leaf Pichwai spiritual artworks.',
  },
  {
    category: 'Packaging & Care',
    question: 'How does Vrindart pack fragile white cement murtis for pan-India shipping?',
    answer:
      'Standard 8.5 cm idol pairs ship inside a dedicated 10 × 8 × 6 cm cushioned twin-divider box with individual multi-layer bubble compartments that isolate crowns, trunks, and lotus pedestals against transit vibration.',
  },
  {
    category: 'Packaging & Care',
    question: 'How should I clean and care for painted or raw white cement idols?',
    answer:
      'Dust gently with a dry soft paintbrush or clean microfiber cloth. Keep white cement idols indoors away from prolonged water immersion, harsh chemicals, or abrasive scrubbers to preserve matte mineral pigments and gold accents.',
  },
  {
    category: 'Shipping & Delivery',
    question: 'What are the pan-India delivery charges and carrier options?',
    answer:
      'Orders dispatch within 1–2 business days from Muzaffarnagar, Uttar Pradesh (PIN 251001). Patrons can choose India Post Registered Parcel for ₹80 or Other Courier Delivery for ₹120 at checkout across serviceable Indian PIN codes.',
  },
  {
    category: 'Shipping & Delivery',
    question: 'What happens if an India Post parcel cannot be delivered at my doorstep?',
    answer:
      'If India Post attempts delivery while no recipient is available or in remote beat zones, the parcel is held at your local destination Post Office—simply present your tracking reference and ID to collect it safely from your nearest Post Office.',
  },
  {
    category: 'Returns & Payments',
    question: 'What is Vrindart’s damage refund and replacement policy?',
    answer:
      'Refund or free replacement for transit damage is valid ONLY with a continuous, uncut 360-degree unboxing video filmed clearly from the sealed parcel (showing the shipping label and all 6 sides) emailed within 48 hours of delivery to support@vrindart.in.',
  },
  {
    category: 'Returns & Payments',
    question: 'What payment methods are accepted on vrindart.in?',
    answer:
      'Vrindart accepts verified UPI, Credit/Debit Cards, Netbanking, and major wallets in Indian Rupees (INR) through server-verified Razorpay checkout with Cloudflare Turnstile protection.',
  },
];

const DEFAULT_OG_IMAGE = '/assets/aistudio/ganesh-lakshmi-set_211d8248.jpg';
const WORKSHOP_IMAGE = '/assets/aistudio/20261031_085536_dc270c57.jpg';
const BRAND_LOGO = '/icon-512x512.png';

function toAbsoluteUrl(origin: string, maybeRelative: string): string {
  if (!maybeRelative) return `${origin}${DEFAULT_OG_IMAGE}`;
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  const normalized = maybeRelative.startsWith('/') ? maybeRelative : `/${maybeRelative}`;
  return `${origin}${normalized}`;
}

const OFFICIAL_SOCIAL_PROFILES = [
  'https://youtube.com/@vrindart',
  'https://www.instagram.com/vrindart.in',
  'https://pin.it/1rZ4SrGxt',
];

function getConfiguredSocialProfiles(): string[] {
  const raw = import.meta.env.VITE_SOCIAL_PROFILES;
  const extra =
    typeof raw === 'string' && raw.trim()
      ? raw
          .split(',')
          .map((entry) => entry.trim())
          .filter((entry) => /^https?:\/\//i.test(entry))
      : [];
  return Array.from(new Set([...OFFICIAL_SOCIAL_PROFILES, ...extra]));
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
    const workshopImageUrl = toAbsoluteUrl(origin, WORKSHOP_IMAGE);
    const sameAs = getConfiguredSocialProfiles();

    const orgSchema: Record<string, unknown> = {
      '@type': 'HomeGoodsStore',
      '@id': `${origin}/#organization`,
      name: 'Vrindart',
      url: origin,
      logo: {
        '@type': 'ImageObject',
        url: logoUrl,
        width: 512,
        height: 512,
      },
      image: defaultImageUrl,
      email: 'support@vrindart.in',
      priceRange: '₹549 – ₹42,000',
      description:
        'Handcrafted pure white cement idols, Ganesh-Lakshmi sets, cement elephant decor, sacred brass, and Pichwai spiritual art made in Muzaffarnagar, Uttar Pradesh.',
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
      ...(sameAs.length > 0 ? { sameAs } : {}),
    };

    const websiteSchema = {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      name: 'Vrindart',
      alternateName: ['vrindart.in', 'Vrindart Studio'],
      url: `${origin}/`,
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
      const featured = products.slice(0, 8);
      structuredData = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          websiteSchema,
          {
            '@type': 'ItemList',
            '@id': `${origin}/#sitenav`,
            name: 'Primary Storefront Navigation',
            itemListElement: [
              { '@type': 'SiteNavigationElement', position: 1, name: 'Shop', url: `${origin}/shop` },
              {
                '@type': 'SiteNavigationElement',
                position: 2,
                name: 'White Cement Idols',
                url: `${origin}/shop?category=White%20Cement%20Idols`,
              },
              {
                '@type': 'SiteNavigationElement',
                position: 3,
                name: 'Cement Decor',
                url: `${origin}/shop?category=Cement%20Decor`,
              },
              {
                '@type': 'SiteNavigationElement',
                position: 4,
                name: 'Sacred Brass',
                url: `${origin}/shop?category=Sacred%20Brass`,
              },
              {
                '@type': 'SiteNavigationElement',
                position: 5,
                name: 'About Vrindart',
                url: `${origin}/about`,
              },
              {
                '@type': 'SiteNavigationElement',
                position: 6,
                name: 'FAQ',
                url: `${origin}/faq`,
              },
            ],
          },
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
            mainEntity: VRINDART_FAQ_ITEMS.slice(0, 5).map((faq) => ({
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
      const cat =
        route.category && route.category !== 'All' && route.category !== 'Saved'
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
      const product = route.id ? products.find((p) => p.id === route.id) : undefined;
      if (!product) {
        title = 'Edition Not Found | Vrindart';
        description =
          'The requested Vrindart sculptural edition could not be located. Browse our active handcrafted collection of white cement idols and spiritual decor.';
        canonical = `${origin}/shop`;
        robots = 'noindex, follow';
        structuredData = {
          '@context': 'https://schema.org',
          '@graph': [orgSchema, websiteSchema],
        };
      } else {
        const cleanTitle =
          product.title.length > 48 ? `${product.title.slice(0, 47).trim()}…` : product.title;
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

        const discount = getProductDiscount(product);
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
            ...(discount.hasDiscount && discount.originalPrice !== null
              ? {
                  priceSpecification: {
                    '@type': 'UnitPriceSpecification',
                    priceType: 'https://schema.org/StrikethroughPrice',
                    price: String(discount.originalPrice),
                    priceCurrency: 'INR',
                  },
                }
              : {}),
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
    } else if (route.page === 'about') {
      title = 'About Vrindart — Muzaffarnagar White Cement Idol & Spiritual Art Studio';
      description =
        'Learn how Vrindart hand-casts pure white cement idols, cures and paints each piece in Muzaffarnagar, UP, serves 150+ households, and ships pan-India cleanly.';
      canonical = `${origin}/about`;
      ogImage = workshopImageUrl;
      ogImageAlt = 'Vrindart white cement idols curing in our Muzaffarnagar, Uttar Pradesh workshop';
      structuredData = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          websiteSchema,
          {
            '@type': 'AboutPage',
            name: title,
            description,
            url: canonical,
            isPartOf: { '@id': `${origin}/#website` },
            mainEntity: { '@id': `${origin}/#organization` },
          },
          {
            '@type': 'Article',
            headline: 'Inside Vrindart Studio: Crafting High-Density White Cement Idols in Muzaffarnagar',
            description,
            image: workshopImageUrl,
            author: { '@id': `${origin}/#organization` },
            publisher: { '@id': `${origin}/#organization` },
            mainEntityOfPage: canonical,
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'About Vrindart', item: canonical },
            ],
          },
        ],
      };
    } else if (route.page === 'faq') {
      title = 'Frequently Asked Questions — Materials, Packing & Delivery | Vrindart';
      description =
        'Answers on Vrindart white cement idol durability, 8.5 cm sizing, DIY raw casts, India Post (₹80) & Courier (₹120) shipping, and unboxing video refund policy.';
      canonical = `${origin}/faq`;
      structuredData = {
        '@context': 'https://schema.org',
        '@graph': [
          orgSchema,
          websiteSchema,
          {
            '@type': 'FAQPage',
            name: title,
            url: canonical,
            mainEntity: VRINDART_FAQ_ITEMS.map((faq) => ({
              '@type': 'Question',
              name: faq.question,
              acceptedAnswer: {
                '@type': 'Answer',
                text: faq.answer,
              },
            })),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'FAQ', item: canonical },
            ],
          },
        ],
      };
    } else if (route.page === 'cart') {
      title = 'Shopping Bag & Checkout | Vrindart';
      description =
        'Complete your verified Razorpay order with India Post (₹80) or Other Courier (₹120) pan-India delivery from Vrindart Studio.';
      canonical = `${origin}/cart`;
      robots = 'noindex, nofollow';
    } else if (route.page === 'auth') {
      title = 'Patron Account & Order History | Vrindart';
      description =
        'Manage your saved shipping address, track handcrafted orders, and rate verified purchases at Vrindart.';
      canonical = `${origin}/auth`;
      robots = 'noindex, nofollow';
    } else if (route.page === 'admin') {
      title = 'Studio Admin Console | Vrindart';
      description = 'Vrindart studio inventory, order fulfillment, and patron review console.';
      canonical = `${origin}/admin`;
      robots = 'noindex, nofollow';
    }

    document.title = title;
    upsertMetaTag('name', 'application-name', 'Vrindart');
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
