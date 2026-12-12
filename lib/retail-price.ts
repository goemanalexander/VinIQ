import type { Wine } from './types';

export type PriceWine = Pick<Wine, 'id' | 'producer' | 'wineName' | 'vintage' | 'bottleSizeML'>;
export type RetailQuote = { valuePerBottle: number; availability: 'listed'; priceNote: string };
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const plain = (value: unknown) => typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&') : '';
const generic = new Set(['casa','vinicola','cantine','cantina','chateau','domaine','des','les','de','du','di','della','delle','del','d','all','uso','doc','docg','igt','igp','rosso','rouge','red','wine','wijn']);
const words = (value: string) => normalized(value).split(' ').filter(v => v.length > 1 && !generic.has(v));
function isType(value: unknown, type: string): boolean {
  return (Array.isArray(value) ? value : [value]).some(v => typeof v === 'string' && v.split(/[\/#]/).at(-1)?.toLowerCase() === type.toLowerCase());
}
function records(value: unknown): Record<string, unknown>[] {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(records);
  const item = value as Record<string, unknown>;
  return [item, ...Object.values(item).filter(v => v && typeof v === 'object').flatMap(records)];
}
function productMatches(product: Record<string, unknown>, wine: PriceWine): boolean {
  const brand = product.brand as Record<string, unknown> | string | undefined;
  const name = normalized([plain(product.name), typeof brand === 'object' ? plain(brand?.name) : plain(brand)].join(' '));
  const producer = words(wine.producer), title = words(wine.wineName);
  // Match identities in product-specific metadata, never navigation or related products.
  if (!producer.length || !producer.every(w => name.split(' ').includes(w)) || !title.length || !title.every(w => name.split(' ').includes(w))) return false;
  const text = normalized([name, plain(product.description), plain(product.size), plain(product.volume), JSON.stringify(product.additionalProperty ?? '')].join(' '));
  const years = [...new Set(text.match(/\b(?:18|19|20)\d{2}\b/g) ?? [])];
  if (wine.vintage === null) {
    if (years.length || !/\b(nv|n v|non vintage|zonder jaargang)\b/.test(text)) return false;
  } else if (years.length !== 1 || years[0] !== String(wine.vintage)) return false;
  // Require explicit standard-bottle evidence; do not assume 750 ml or divide case prices.
  const raw = [plain(product.name), plain(product.description), plain(product.size), plain(product.volume), JSON.stringify(product.additionalProperty ?? '')].join(' ').toLowerCase();
  const sizes: number[] = [];
  for (const match of raw.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(ml|cl|litres?|liters?|liter|litre|l)\b/g)) {
    const n = Number(match[1].replace(',', '.'));
    sizes.push(Math.round(n * (match[2] === 'cl' ? 10 : match[2] === 'ml' ? 1 : 1000)));
  }
  if (!sizes.length || sizes.some(n => n !== wine.bottleSizeML)) return false;
  if (/\b(?:[2-9]|\d{2,})\s*(?:x|×|flessen|bottles|bouteilles)|\b(?:case|doos|carton|pakket|pack|coffret)\b/i.test(raw)) return false;
  return true;
}
/** Only unambiguous EUR single-product offers for the exact identity, vintage and size.
 * No search snippets, aggregate lowPrice, currency conversion or inferred purchase-price fallback.
 */
export function extractRetailQuote(html: string, wine: PriceWine): RetailQuote {
  const products: Record<string, unknown>[] = [];
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    try { products.push(...records(JSON.parse(match[1])).filter(item => isType(item['@type'], 'Product'))); } catch { /* malformed block is not price evidence */ }
  }
  const candidates: number[] = [];
  let unavailable = false;
  // Some shops publish bottle size in the primary product specification rather than JSON-LD.
  // Use only explicitly labelled size cells, and only on a single-product page.
  const pageSizes = products.length === 1 ? [...html.matchAll(/<(?:dt|th|td)\b[^>]*>\s*(?:Inhoud|Flesinhoud|Volume|Bottle size|Inhalt)\s*<\/(?:dt|th|td)>\s*<(?:dd|td)\b[^>]*>([^<]{1,60})<\/(?:dd|td)>/gi)].map(m => m[1]) : [];
  const withSizes = products.map(p => pageSizes.length ? { ...p, size: [plain(p.size), ...pageSizes].join(' ') } : p);
  for (const product of withSizes.filter(p => productMatches(p, wine))) {
    // Multi-variant products require a variant-specific source, rather than a range of prices.
    if (product.hasVariant || product.isVariantOf) continue;
    const offers = (Array.isArray(product.offers) ? product.offers : [product.offers])
      .filter((o): o is Record<string, unknown> => !!o && typeof o === 'object' && isType(o['@type'], 'Offer'));
    for (const offer of offers) {
      if (offer.priceCurrency !== 'EUR' || offer.eligibleQuantity || offer.priceSpecification) continue;
      if (!/\/(?:InStock|LimitedAvailability)$/.test(String(offer.availability))) { unavailable = true; continue; }
      if (offer.priceValidUntil && (typeof offer.priceValidUntil !== 'string' || offer.priceValidUntil.slice(0, 10) < new Date().toISOString().slice(0, 10))) continue;
      const rawPrice = offer.price;
      const value = typeof rawPrice === 'number' ? rawPrice : typeof rawPrice === 'string' && /^\d+(?:[.,]\d{1,2})?$/.test(rawPrice) ? Number(rawPrice.replace(',', '.')) : NaN;
      if (Number.isFinite(value) && value > 0 && value <= 100000) candidates.push(value);
    }
  }
  const distinct = [...new Set(candidates)];
  if (distinct.length !== 1) throw new Error(unavailable && !distinct.length ? 'Geen beschikbare EUR-prijs voor de juiste wijn, jaargang en flesmaat.' : 'Geen eenduidige actuele EUR-prijs voor de juiste wijn, jaargang en flesmaat.');
  return { valuePerBottle: distinct[0], availability: 'listed', priceNote: 'Actuele winkelprijs voor deze jaargang en flesmaat; exclusief verzending.' };
}
