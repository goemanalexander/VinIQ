import { test, expect } from '@playwright/test';
import { makeInitialCellar } from '../../lib/initial-cellar';
import { buildTasteProfile, extractTastings } from '../../lib/taste-profile';
import type { WineWithCount } from '../../lib/types';

const oldNote = ['Proefnotitie 1/12/2026 · 9/10',
  'Hoe lekker vind je deze wijn? Heerlijk', 'Hoe zuur smaakt hij? Een beetje',
  'Welke kleur geef je de smaak? Bordeaux', 'Hoe voelt hij in je mond? Boterig',
  'Zou je hem opnieuw kopen? Zeker!', 'Extra: Bestaande proefnotitie behouden'].join('\n');

test('taste profile counts each selected characteristic and still reads legacy notes', () => {
  const wine: WineWithCount = { ...makeInitialCellar().wines[1], bottleCount: 6, drinkWindowStatus: 'unknown',
    notes: oldNote + '\n\n' + oldNote.replace('1/12/2026', '6/12/2026')
      .replace('smaak? Bordeaux', 'smaak? Bordeaux · Paars')
      .replace('mond? Boterig', 'mond? Zacht / rond · Boterig') };
  const tastings = extractTastings(wine);
  expect(tastings).toHaveLength(2);
  expect(tastings[0].texture).toBe('Boterig');
  expect(tastings[1].texture).toBe('Zacht / rond · Boterig');
  const profile = buildTasteProfile([wine]);
  expect(profile.likedColors).toEqual(['Bordeaux', 'Paars']);
  expect(profile.likedTextures).toEqual(['Boterig', 'Zacht / rond']);
});

test('multiple tasting answers survive saving and reload alongside existing history', async ({ page }) => {
  const snapshot = makeInitialCellar();
  snapshot.wines.find(w => w.id === 'seed-wine-bennati')!.notes = oldNote;
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: null }));
  await page.addInitScript(data => {
    if (!localStorage.getItem('viniq-cellar-v1')) localStorage.setItem('viniq-cellar-v1', JSON.stringify(data));
  }, snapshot);
  await page.goto('/kelder/wijn/seed-wine-bennati/proeven');
  const groups = page.getByRole('group');
  await groups.nth(0).getByRole('button', { name: 'Lekker', exact: true }).click();
  await groups.nth(0).getByRole('button', { name: 'Heerlijk', exact: true }).click();
  await expect(groups.nth(0).getByRole('button', { pressed: true })).toHaveCount(1);
  await groups.nth(1).getByRole('button', { name: 'Helemaal niet', exact: true }).click();
  await groups.nth(2).getByRole('button', { name: 'Bordeaux', exact: true }).click();
  await groups.nth(2).getByRole('button', { name: 'Paars', exact: true }).click();
  await groups.nth(3).getByRole('button', { name: 'Zacht / rond', exact: true }).click();
  await groups.nth(3).getByRole('button', { name: 'Boterig', exact: true }).click();
  await expect(groups.nth(2).getByRole('button', { pressed: true })).toHaveCount(2);
  await expect(groups.nth(3).getByRole('button', { pressed: true })).toHaveCount(2);
  await groups.nth(4).getByRole('button', { name: 'Misschien', exact: true }).click();
  await groups.nth(4).getByRole('button', { name: 'Zeker!', exact: true }).click();
  await expect(groups.nth(4).getByRole('button', { pressed: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Proefnotitie bewaren' }).click();
  await expect(page).toHaveURL(/\/kelder\/wijn\/seed-wine-bennati$/);
  await page.reload();
  await expect(page.getByText('Mijn proefhistoriek (2)')).toBeVisible();
  await expect(page.getByText('Bestaande proefnotitie behouden', { exact: true })).toBeVisible();
  await expect(page.getByText('Bordeaux · Paars · Zacht / rond · Boterig · Helemaal niet', { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!).wines.find((w: {id: string}) => w.id === 'seed-wine-bennati').notes);
  expect(saved).toContain(oldNote);
  expect(saved).toContain('Hoe voelt hij in je mond? Zacht / rond · Boterig');
  expect(saved).toContain('Hoe lekker vind je deze wijn? Heerlijk');
});

test('multi-select answers toggle off, unknown is exclusive and all five questions stay required', async ({ page }) => {
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: null }));
  await page.goto('/kelder/wijn/seed-wine-bennati/proeven');
  const groups = page.getByRole('group');
  for (let i = 0; i < 5; i++) await groups.nth(i).getByRole('button').first().click();
  const colors = groups.nth(2);
  const texture = groups.nth(3);
  await colors.getByRole('button', { name: 'Bordeaux', exact: true }).click();
  await colors.getByRole('button', { name: 'Anders / weet ik niet', exact: true }).click();
  await expect(colors.getByRole('button', { pressed: true })).toHaveCount(1);
  await colors.getByRole('button', { name: 'Bordeaux', exact: true }).click();
  await expect(colors.getByRole('button', { name: 'Anders / weet ik niet', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await texture.getByRole('button', { name: 'Weet ik niet', exact: true }).click();
  await expect(texture.getByRole('button', { pressed: true })).toHaveCount(1);
  await texture.getByRole('button', { name: 'Boterig', exact: true }).click();
  await expect(texture.getByRole('button', { name: 'Weet ik niet', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await colors.getByRole('button', { name: 'Bordeaux', exact: true }).click();
  await expect(colors.getByRole('button', { pressed: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Proefnotitie bewaren' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Beantwoord alle vijf vragen.' })).toBeVisible();
  await expect(page).toHaveURL(/\/proeven$/);
});
