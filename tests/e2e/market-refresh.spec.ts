import { test, expect } from '@playwright/test';
import { makeInitialCellar } from '../../lib/initial-cellar';
import { extractRetailQuote } from '../../lib/retail-price';
import { isPublicIPv4, productUrl } from '../../lib/server/public-product-page';

const wine = makeInitialCellar().wines[1];
const offer = { '@type': 'Offer', price: '27.95', priceCurrency: 'EUR', availability: 'https://schema.org/InStock' };
const product = { '@type': 'Product', name: 'Casa Vinicola Bennati Amarone della Valpolicella 2021', description: 'Een fles 750 ml', offers: offer };
const html = (p: unknown) => `<script type="application/ld+json">${JSON.stringify(p)}</script>`;

test('only exact vintage/size EUR product offers are accepted, never snippets or other wines', () => {
  expect(extractRetailQuote(html(product), wine).valuePerBottle).toBe(27.95);
  expect(extractRetailQuote(html({ ...product, description: '' }) + '<dl><dt>Inhoud</dt><dd>0,75 liter</dd></dl>', wine).valuePerBottle).toBe(27.95);
  const invalid = [
    { ...product, name: product.name.replace('2021','2022') },
    { ...product, name: product.name.replace('Bennati', 'Other') },
    { ...product, description: '1500 ml' }, { ...product, description: 'Een fles' },
    { ...product, description: 'Doos 6 flessen 750 ml' },
    { ...product, offers: { ...offer, priceCurrency: 'USD' } },
    { ...product, offers: { ...offer, availability: 'https://schema.org/OutOfStock' } },
    { ...product, offers: { ...offer, priceValidUntil: '2020-01-01' } },
    { ...product, offers: { ...offer, price: '27.95 per case' } },
    { ...product, offers: { '@type': 'AggregateOffer', lowPrice: 10, priceCurrency: 'EUR' } },
    { ...product, offers: [offer, { ...offer, price: 99 }] },
    { ...product, hasVariant: { name: 'Different vintage' } },
  ];
  for (const p of invalid) expect(() => extractRetailQuote(html(p), wine)).toThrow();
  expect(() => extractRetailQuote('<title>' + product.name + ' 750 ml €27.95</title>', wine)).toThrow();
  expect(() => extractRetailQuote(html({ ...product, name: product.name.replace('2021', '') }), { ...wine, vintage: null })).toThrow();
});

test('product fetcher rejects private addresses and unsafe destinations', () => {
  for (const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','172.16.0.1','192.168.1.1','0.0.0.0','100.100.100.200','198.18.0.1','224.0.0.1','::1']) expect(isPublicIPv4(ip)).toBe(false);
  expect(isPublicIPv4('8.8.8.8')).toBe(true);
  for (const url of ['http://example.com','https://127.0.0.1','https://[::1]','https://foo.local','https://foo.internal','https://user:pass@example.com','https://example.com:1234','file:///etc/passwd']) expect(() => productUrl(url)).toThrow();
});

test('refresh route requires authentication and same-origin before contacting a price source', async ({ request }) => {
  const body = { wine, sourceUrl: 'https://example.com/wine' };
  const crossOrigin = await request.post('/api/market-prices', { data: body, headers: { origin: 'https://evil.example' } });
  expect(crossOrigin.status()).toBe(403);
  const unsigned = await request.post('/api/market-prices', { data: body, headers: { origin: 'http://127.0.0.1:3000' } });
  expect(unsigned.status()).toBe(401);
});

test('one cellar-wide button appends confirmed prices and preserves failed and unknown prices', async ({ page }) => {
  const snapshot = makeInitialCellar();
  const checkedAt = new Date().toISOString();
  const oldDate = '2026-01-01T10:00:00.000Z';
  for (const w of snapshot.wines.slice(0,2)) snapshot.valuations.push({ id: 'old:' + w.id, wineId: w.id, valuePerBottle: 20, source: 'Example', sourceUrl: 'https://example.com/' + w.id, updatedAt: oldDate });
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: null }));
  await page.addInitScript(data => {
    if (!localStorage.getItem('viniq-cellar-v1')) localStorage.setItem('viniq-cellar-v1', JSON.stringify(data));
  }, snapshot);
  let requests = 0;
  await page.route('**/api/market-prices', async route => {
    requests++;
    const { wine: requested } = route.request().postDataJSON();
    if (requested.id !== wine.id) return route.fulfill({ status: 422, json: { message: 'Prijsbron niet bereikbaar.' } });
    await new Promise(resolve => setTimeout(resolve, 100));
    return route.fulfill({ json: { checkedAt, price: { wineId: wine.id, vintage: wine.vintage, bottleSizeML: wine.bottleSizeML,
      valuePerBottle: 27.95, availability: 'listed', source: 'Example', sourceUrl: 'https://example.com/' + wine.id } } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Marktwaarde vernieuwen', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 van 14 wijnen vernieuwd.' })).toBeVisible();
  expect(requests).toBe(2);
  await page.getByText('Niet vernieuwde wijnen bekijken', { exact: true }).click();
  await expect(page.getByText('Nog geen gekoppelde prijsbron; waarde niet vernieuwd.').first()).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!));
  expect(saved.valuations).toHaveLength(3);
  expect(saved.valuations.slice(0,2)).toEqual(snapshot.valuations);
  expect(saved.valuations[2]).toMatchObject({ wineId: wine.id, valuePerBottle: 27.95, updatedAt: checkedAt });
  for (const key of ['wines','bottles','acquisitions']) expect(saved[key]).toEqual(snapshot[key as keyof typeof snapshot]);
  expect(saved.events.slice(0,34)).toEqual(snapshot.events);
  expect(saved.events[34].type).toBe('market_value_updated');
  await page.reload();
  await page.getByRole('button', { name: 'Gastweergave inschakelen' }).click();
  await expect(page.getByRole('button', { name: 'Marktwaarde vernieuwen', exact: true })).toHaveCount(0);
});
