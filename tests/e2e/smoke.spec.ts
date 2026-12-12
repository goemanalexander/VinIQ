import { test, expect } from '@playwright/test';

test('dashboard loads on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByText('Fles toevoegen').first()).toBeVisible();
});

test('rack displays all 24 occupied slots', async ({ page }) => {
  await page.goto('/kelder/rek');
  await expect(page.getByText('24/24 bezet')).toBeVisible();
});

test('official cellar shows 34 bottles and 14 wines', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('34', { exact: true })).toBeVisible();
  await expect(page.getByText('14', { exact: true })).toBeVisible();
});

test('new purchased wine is added with decimal price and survives reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Fles toevoegen' }).first().click();
  await expect(page).toHaveURL(/\/kelder\/toevoegen/);
  await page.getByLabel('Producent *').fill('Testdomein');
  await page.getByLabel('Naam van de wijn *').fill('Reserve Test');
  await page.getByLabel('Jaargang (leeg = N.V.)').fill('2021');
  await page.getByLabel('Land', { exact: true }).selectOption('Italië');
  await page.getByLabel('Actiedatum').fill('2026-01-03');
  await page.getByLabel('Aantal flessen *').fill('2');
  const price = page.getByLabel('Aankoopprijs per fles (€) *');
  await expect(price).toHaveAttribute('inputmode', 'decimal');
  await price.fill('12,95');
  await page.getByRole('button', { name: 'Wijn en flessen toevoegen' }).click();
  await expect(page).toHaveURL(/\/kelder\/wijn\/wine-/);
  await expect(page.getByText('×2').first()).toBeVisible();
  await expect(page.getByText('12,95', { exact: false }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('Reserve Test').first()).toBeVisible();
  const purchased = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!));
  expect(purchased.acquisitions.at(-1).date).toBe('2026-01-03');
  expect(purchased.events.at(-1).occurredOn).toBe('2026-01-03');
  await expect(page.getByText('×2').first()).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('36', { exact: true })).toBeVisible();
  await expect(page.getByText('15', { exact: true })).toBeVisible();
});

test('gift adds two bottles in adjacent box when rack is full and records history', async ({ page }) => {
  await page.goto('/kelder/toevoegen');
  await page.getByLabel('Producent *').fill('Geschenk Domein');
  await page.getByLabel('Naam van de wijn *').fill('Cadeau Cuvée');
  await page.getByLabel('Aantal flessen *').fill('2');
  await page.getByLabel('Cadeau gekregen').check();
  await expect(page.getByLabel('Aankoopprijs per fles (€) *')).toHaveCount(0);
  await expect(page.getByLabel('Positie eerste fles').locator('option')).toHaveCount(1);
  await page.getByRole('button', { name: 'Wijn en flessen toevoegen' }).click();
  await expect(page.getByText('×2').first()).toBeVisible();
  await expect(page.getByText('Buiten rek', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Buiten rek', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Geschenk', { exact: true }).first()).toBeVisible();
  await page.goto('/kelder/rek');
  await expect(page.getByText('24/24 bezet')).toBeVisible();
  await page.goto('/kelder/geschiedenis');
  await expect(page.getByRole('article').getByRole('link', { name: /Cadeau Cuvée/ }).first()).toBeVisible();
});

test('existing wine price uses decimal keypad and accepts comma', async ({ page }) => {
  await page.goto('/kelder');
  await page.locator('a[href^="/kelder/wijn/"]').first().click();
  const price = page.getByPlaceholder('Aankoopprijs per fles (€)');
  await expect(price).toHaveAttribute('inputmode', 'decimal');
  await price.fill('9,75');
  await page.getByRole('button', { name: '+ Fles toevoegen' }).click();
  await page.reload();
  await expect(page.getByText('9,75', { exact: false }).first()).toBeVisible();
});

test('guest view hides prices, totals, backups and edit actions across pages', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Aankoopwaarde')).toBeVisible();
  await page.getByRole('button', { name: 'Gastweergave inschakelen' }).click();
  await expect(page.getByText('Aankoopwaarde')).toHaveCount(0);
  await expect(page.getByText('Marktwaarde')).toHaveCount(0);
  await page.goto('/kelder');
  await expect(page.getByRole('button', { name: 'Download back-up van mijn kelder (JSON)' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Nieuwe wijn toevoegen' })).toHaveCount(0);
  await expect(page.getByText('€/fl.', { exact: false })).toHaveCount(0);
  await page.goto('/kelder/wijn/seed-wine-bennati');
  await expect(page.getByText('Waarde van je voorraad')).toHaveCount(0);
  await expect(page.getByText('Aankoop/fl.')).toHaveCount(0);
  await expect(page.getByText('Voorraad beheren')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Gastweergave uitschakelen' })).toBeVisible();
  await page.getByRole('button', { name: 'Gastweergave uitschakelen' }).click();
  await expect(page.getByText('Waarde van je voorraad')).toBeVisible();
});

test('indicative drinking window can be manually edited and survives reload', async ({ page }) => {
  await page.goto('/kelder');
  await page.goto('/kelder/wijn/seed-wine-bennati');
  await expect(page.getByText('indicatie', { exact: false }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Aanpassen' }).click();
  await expect(page.getByText('Stijlindicatie:', { exact: false })).toBeVisible();
  await page.getByLabel('Drinken vanaf').fill('2028');
  await page.getByLabel('Drinken tot').fill('2038');
  await page.getByRole('button', { name: 'Drinkvenster opslaan' }).click();
  await expect(page.getByText('2028–2038', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText('2028–2038', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Aanpassen' }).click();
  await page.getByLabel('Drinken vanaf').fill('2039');
  await page.getByLabel('Drinken tot').fill('2030');
  await page.getByRole('button', { name: 'Drinkvenster opslaan' }).click();
  await expect(page.getByText('Ongeldig drinkvenster')).toBeVisible();
});

test('compact guest toggle hides prices and remains usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Gastweergave inschakelen' });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveText('Gastweergave');
  const width = await toggle.evaluate(el => el.getBoundingClientRect().width);
  expect(width).toBeLessThan(180);
  await toggle.click();
  await expect(page.getByRole('button', { name: 'Gastweergave uitschakelen' })).toHaveText('Gast aan');
  await expect(page.getByText('Aankoopwaarde')).toHaveCount(0);
});

test('personal drinking recommendation is separate from general window and respects overrides', async ({ page }) => {
  await page.goto('/kelder/wijn/seed-wine-bennati');
  await expect(page.getByText('Voor jouw smaak:', { exact: false })).toBeVisible();
  await expect(page.getByText('Persoonlijke inschatting binnen het drinkvenster, geen garantie.')).toBeVisible();
  await expect(page.getByText('indicatie', { exact: false }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Aanpassen' }).click();
  await page.getByLabel('Drinken vanaf').fill('2030');
  await page.getByLabel('Drinken tot').fill('2032');
  await page.getByRole('button', { name: 'Drinkvenster opslaan' }).click();
  await expect(page.getByText('2030–2032', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Voor jouw smaak: 2031')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Voor jouw smaak: 2031')).toBeVisible();
});

test('bottle picker shows readable locations without internal IDs', async ({ page }) => {
  await page.goto('/kelder/wijn/seed-wine-gran-sasso');
  const picker = page.locator('select').first();
  await expect(picker).toBeVisible();
  const options = await picker.locator('option').allTextContents();
  expect(options.length).toBeGreaterThan(1);
  expect(options.some(s => s.startsWith('Rek '))).toBeTruthy();
  expect(options.some(s => /Buiten rek(?: — doos naast rek)? · fles [12]/.test(s))).toBeTruthy();
  expect(options.every(s => !/ · [a-z0-9-]{5}$/.test(s))).toBeTruthy();
});

test('five tasting questions save rating and append tasting history', async ({ page }) => {
  await page.goto('/kelder/wijn/seed-wine-bennati');
  await page.getByRole('link', { name: 'Vijf proefvragen beantwoorden' }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('group').nth(i).getByRole('button').first().click();
  await page.getByLabel('Mijn score (1–10)').fill('9');
  await page.getByLabel('Extra opmerkingen (optioneel)').fill('Heerlijke wijn');
  await page.getByRole('button', { name: 'Proefnotitie bewaren' }).click();
  await expect(page.getByText('Heerlijke wijn', { exact: false }).first()).toBeVisible();
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('viniq-cellar-v1')?.includes('Heerlijke wijn'))).toBe(true);
  await page.reload();
  await expect.poll(async () => page.evaluate(() => localStorage.getItem('viniq-cellar-v1')?.includes('Heerlijke wijn'))).toBe(true);
  await expect(page.getByText('Heerlijke wijn', { exact: false }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Vijf proefvragen beantwoorden' }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('group').nth(i).getByRole('button').nth(1).click();
  await page.getByRole('button', { name: 'Proefnotitie bewaren' }).click();
  await expect(page.getByText('Heerlijke wijn', { exact: false }).first()).toBeVisible();
});

test('evening recommendations filter own cellar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Wat drinken we vanavond/ }).click();
  await expect(page).toHaveURL(/kelder\/vanavond/);
  await expect(page.getByText('Suggestie 1')).toBeVisible();
  await page.getByLabel('Waar heb je zin in?').selectOption('fris');
  await expect(page.getByText('Suggestie 1')).toBeVisible();
});

test('label upload saves resized image and survives reload', async ({ page }) => {
  await page.goto('/kelder/wijn/seed-wine-bennati');
  await page.locator('input[type=file][accept="image/*"]').setInputFiles('tests/images/bottle/001-zenato-ripassa-front.jpg');
  await expect(page.getByAltText('Etiket van de wijn')).toBeVisible();
  await page.reload();
  await expect(page.getByAltText('Etiket van de wijn')).toBeVisible();
});

test('only Rek is active on the rack screen', async ({ page }) => {
  await page.goto('/kelder/rek');
  const nav = page.getByRole('navigation', { name: 'Navigatie' });
  const rack = nav.getByRole('link', { name: 'Rek' });
  const cellar = nav.getByRole('link', { name: 'Mijn Kelder' });
  await expect(rack.locator('span.h-0\\.5')).toHaveCount(1);
  await expect(cellar.locator('span.h-0\\.5')).toHaveCount(0);
  await cellar.click();
  await expect(cellar.locator('span.h-0\\.5')).toHaveCount(1);
  await expect(rack.locator('span.h-0\\.5')).toHaveCount(0);
});

test('tasting supports color associations and buttery mouthfeel', async ({ page }) => {
  await page.goto('/kelder/wijn/seed-wine-bennati/proeven');
  await page.getByRole('group', { name: /Hoe lekker/ }).getByRole('button', { name: 'Heerlijk' }).click();
  await page.getByRole('group', { name: /Hoe zuur/ }).getByRole('button', { name: 'Een beetje' }).click();
  await page.getByRole('group', { name: /Welke kleur/ }).getByRole('button', { name: 'Paars' }).click();
  await page.getByRole('group', { name: /Hoe voelt/ }).getByRole('button', { name: 'Boterig' }).click();
  await page.getByRole('group', { name: /opnieuw kopen/ }).getByRole('button', { name: 'Zeker!' }).click();
  await page.getByRole('button', { name: 'Proefnotitie bewaren' }).click();
  await expect(page.getByText('Paars', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Boterig', { exact: false }).first()).toBeVisible();
});

test('taste profile starts cautiously and learns from three different rated wines', async ({ page }) => {
  await page.goto('/kelder/vanavond');
  await expect(page.getByText('Nog te weinig gegevens')).toBeVisible();
  await page.evaluate(() => {
    const key = 'viniq-cellar-v1';
    const snapshot = JSON.parse(localStorage.getItem(key)!);
    const ids = ['seed-wine-bennati', 'seed-wine-mastieri', 'seed-wine-ritardatario'];
    for (const wine of snapshot.wines) {
      if (!ids.includes(wine.id)) continue;
      wine.notes = [
        wine.notes || '',
        'Proefnotitie 29/10/2026 · 9/10',
        'Hoe lekker vind je deze wijn? Heerlijk',
        'Hoe zuur smaakt hij? Een beetje',
        'Welke kleur geef je de smaak? Bordeaux',
        'Hoe voelt hij in je mond? Boterig',
        'Zou je hem opnieuw kopen? Zeker!'
      ].filter(Boolean).join('\n');
    }
    localStorage.setItem(key, JSON.stringify(snapshot));
  });
  await page.reload();
  await expect(page.getByText('Profiel in opbouw')).toBeVisible();
  await expect(page.getByText('Jouw smaakkleuren: Bordeaux')).toBeVisible();
  await expect(page.getByText('Mondgevoel dat je waardeert: Boterig')).toBeVisible();
  await expect(page.getByText('Goed beoordeelde stijlen:', { exact: false })).toBeVisible();
  await expect(page.getByText('Je gaf eerder een goede score aan', { exact: false }).first()).toBeVisible();
});

test('existing wine bulk purchase records one batch and individual bottles', async ({ page }) => {
  await page.goto('/kelder/wijn/seed-wine-bennati');
  await page.getByLabel('Aantal flessen').fill('3');
  await page.getByPlaceholder('Aankoopprijs per fles (€)').fill('19,10');
  await page.getByRole('button', { name: '+ Flessen toevoegen' }).click();
  await expect(page.getByText('×9').first()).toBeVisible();
  await expect(page.getByText('× 3', { exact: false }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('×9').first()).toBeVisible();
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!));
  const latest = data.acquisitions.filter((a: {wineId: string; quantity: number}) => a.wineId === 'seed-wine-bennati' && a.quantity === 3);
  expect(latest).toHaveLength(1);
  expect(data.bottles.filter((b: {acquisitionId: string}) => b.acquisitionId === latest[0].id)).toHaveLength(3);
  expect(data.events.filter((e: {bottleId: string}) => data.bottles.some((b: {id: string; acquisitionId: string}) => b.acquisitionId === latest[0].id && b.id === e.bottleId))).toHaveLength(3);
});

test('tasting history displays dated score and optional comment', async ({ page }) => {
  await page.goto('/kelder/wijn/seed-wine-bennati/proeven');
  for (let i = 0; i < 5; i++) await page.getByRole('group').nth(i).getByRole('button').first().click();
  await page.getByLabel('Mijn score (1–10)').fill('9');
  await page.getByLabel('Extra opmerkingen (optioneel)').fill('Zacht en aangenaam');
  await page.getByRole('button', { name: 'Proefnotitie bewaren' }).click();
  await expect(page.getByText('Mijn proefhistoriek (1)')).toBeVisible();
  await expect(page.getByText('Zacht en aangenaam', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Mijn proefhistoriek (1)')).toBeVisible();
});

test('maturity advice uses preferred period without changing cellar stock', async ({ page }) => {
  await page.goto('/kelder/drinkprioriteiten');
  await expect(page.getByText('Rijpheid & drinkadvies')).toBeVisible();
  await expect(page.getByText('drinkvensters zijn schattingen', { exact: false })).toBeVisible();
  const countBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!).bottles.length);
  await page.goto('/kelder/wijn/seed-wine-bennati/bewerken');
  const year = new Date().getFullYear();
  await page.getByLabel('Drinken vanaf').fill(String(year));
  await page.getByLabel('Drinken tot').fill(String(year + 8));
  await page.getByRole('button', { name: 'Drinkvenster opslaan' }).click();
  await page.goto('/kelder/drinkprioriteiten');
  await expect(page.getByText('Al drinkbaar, maar voor jouw voorkeur', { exact: false }).first()).toBeVisible();
  const countAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!).bottles.length);
  expect(countAfter).toBe(countBefore);
});

test('official inventory has 34 individually located bottles and no invented purchase values', async ({ page }) => {
  await page.goto('/');
  const snapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!));
  expect(snapshot.wines).toHaveLength(14);
  expect(snapshot.bottles).toHaveLength(34);
  expect(snapshot.bottles.filter((b: {location: {type: string}}) => b.location.type === 'rack')).toHaveLength(24);
  expect(snapshot.bottles.filter((b: {location: {type: string; label?: string}}) => b.location.type === 'outside' && b.location.label === 'doos naast rek')).toHaveLength(10);
  const slots = snapshot.bottles.filter((b: {location: {type: string}}) => b.location.type === 'rack').map((b: {location: {row: string; col: number}}) => b.location.row + b.location.col);
  expect(new Set(slots).size).toBe(24);
  const byId = (id: string) => snapshot.bottles.filter((b: {wineId: string}) => b.wineId === 'seed-wine-' + id);
  expect(byId('cdp').map((b: {location: {row: string; col: number}}) => b.location.row + b.location.col)).toEqual(['C4','C5','C6']);
  expect(byId('bennati').map((b: {location: {row: string; col: number}}) => b.location.row + b.location.col)).toEqual(['D1','D2','D3','D4','D5','D6']);
  expect(byId('marufa')[0].location).toEqual({ type: 'rack', row: 'A', col: 6 });
  expect(snapshot.wines.some((w: {id: string}) => w.id === 'seed-wine-masso')).toBe(false);
  expect(snapshot.acquisitions.filter((a: {type: string}) => a.type === 'gift')).toHaveLength(5);
  expect(snapshot.acquisitions.filter((a: {type: string; pricePerBottle: number}) => a.type === 'gift' && a.pricePerBottle !== 0)).toHaveLength(0);
  expect(snapshot.acquisitions.reduce((sum: number, a: {quantity: number; pricePerBottle: number}) => sum + a.quantity * a.pricePerBottle, 0)).toBeCloseTo(362.76);
});

test('unvalued gift and purchased wines never inherit purchase price as market value', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Onbekend', { exact: true }).first()).toBeVisible();
  await page.goto('/kelder/wijn/seed-wine-marufa');
  await expect(page.getByText('Marktwaarde/fl.')).toBeVisible();
  await expect(page.getByText('Onbekend', { exact: true })).toBeVisible();
  await expect(page.getByText('nog niet bepaald', { exact: false })).toBeVisible();
});
