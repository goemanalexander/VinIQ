import { test, expect } from '@playwright/test';
import { makeInitialCellar } from '../../lib/initial-cellar';
import { cellarDiary, diaryDate } from '../../lib/cellar-diary';
import { actionDate, todayInBelgium, validCalendarDate } from '../../lib/action-date';

const legacyNote = 'Proefnotitie 1/12/2026 · 9/10\nHoe lekker vind je deze wijn? Heerlijk\nHoe zuur smaakt hij? Een beetje\nWelke kleur geef je de smaak? Bordeaux\nHoe voelt hij in je mond? Boterig\nZou je hem opnieuw kopen? Zeker!';

test('diary projects old tastings once and sorts by actual dates without mutating history', () => {
  const snapshot = makeInitialCellar();
  snapshot.wines[1].notes = legacyNote;
  const before = structuredClone(snapshot);
  expect(cellarDiary(snapshot).filter(e => e.type === 'tasted')).toHaveLength(1);
  expect(snapshot).toEqual(before);
  snapshot.events.push({ id: 'tasting-event', type: 'tasted', wineId: snapshot.wines[1].id, tastingIndex: 0,
    occurredOn: '2026-12-01', timestamp: '2026-12-10T12:00:00Z' });
  snapshot.events.push({ id: 'drank-event', type: 'drank', wineId: snapshot.wines[1].id,
    occurredOn: '2026-12-02', timestamp: '2026-12-09T12:00:00Z' });
  const diary = cellarDiary(snapshot);
  expect(diary.filter(e => e.type === 'tasted')).toHaveLength(1);
  expect(diary[0].id).toBe('drank-event');
  expect(diaryDate(diary[1])).toBe('2026-12-01');
  expect(todayInBelgium(new Date('2026-12-12T23:30:00Z'))).toBe('2026-12-13');
  expect(todayInBelgium(new Date('2026-06-12T22:30:00Z'))).toBe('2026-06-13');
  for (const date of ['2026-02-30','2026-13-01','invalid','']) expect(validCalendarDate(date)).toBe(false);
  expect(() => actionDate('2999-01-01')).toThrow('actiedatum');
});

test('backdated bottle actions persist, retain immutable records and filter singly, together or all', async ({ page }) => {
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: null }));
  page.on('dialog', dialog => dialog.accept());
  await page.goto('/kelder/wijn/seed-wine-bennati');
  const today = todayInBelgium();
  await expect(page.getByLabel('Actiedatum')).toHaveValue(today);
  await page.getByLabel('Actiedatum').fill('2026-01-02');
  await page.getByRole('button', { name: '🍷 Opgedronken', exact: true }).click();
  await expect(page.getByText('×5', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '🎁 Weggegeven', exact: true }).click();
  await expect(page.getByText('×4', { exact: true })).toBeVisible();
  await page.getByLabel('Actiedatum').fill('2026-01-03');
  await page.getByRole('button', { name: 'Fles verplaatsen', exact: true }).click();
  await expect(page.getByText('Buiten rek', { exact: true }).first()).toBeVisible();
  await page.getByLabel('Aantal flessen', { exact: true }).fill('2');
  await page.getByPlaceholder('Aankoopprijs per fles (€)').fill('10');
  await page.getByRole('button', { name: '+ Flessen toevoegen', exact: true }).click();
  await expect(page.getByText('×6', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('×6', { exact: true })).toBeVisible();
  const state = await page.evaluate(() => ({ snapshot: JSON.parse(localStorage.getItem('viniq-cellar-v1')!), backup: JSON.parse(localStorage.getItem('viniq-before-diary-v1')!) }));
  expect(state.backup.events).toEqual(makeInitialCellar().events);
  expect(state.snapshot.events.slice(0, 34)).toEqual(makeInitialCellar().events);
  expect(state.snapshot.events.slice(34).map((e: { occurredOn: string }) => e.occurredOn)).toEqual(['2026-01-02','2026-01-02','2026-01-03','2026-01-03','2026-01-03']);
  expect(state.snapshot.acquisitions.at(-1).date).toBe('2026-01-03');
  expect(state.snapshot.events[34].timestamp.slice(0, 10)).not.toBe('2026-01-02');
  await page.goto('/kelder/geschiedenis');
  await page.getByRole('button', { name: 'Alles wissen', exact: true }).click();
  await expect(page.getByText('Kies minstens één soort actie.')).toBeVisible();
  const filters = page.getByRole('group', { name: 'Soort actie', exact: true });
  await filters.getByRole('button', { name: 'Gedronken', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await filters.getByRole('button', { name: 'Weggegeven', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: '2/1/2026', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Alles selecteren', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(39);
  await page.getByLabel('Wijn', { exact: true }).selectOption('seed-wine-cdp');
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.getByRole('button', { name: 'Gastweergave inschakelen' }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByText('Je dagboek is privé.', { exact: false })).toBeVisible();
});

test('tasting with chosen date keeps old notes and appears once after reload', async ({ page }) => {
  const snapshot = makeInitialCellar();
  snapshot.wines[1].notes = legacyNote;
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: null }));
  await page.addInitScript(data => {
    if (!localStorage.getItem('viniq-cellar-v1')) localStorage.setItem('viniq-cellar-v1', JSON.stringify(data));
  }, snapshot);
  await page.goto('/kelder/wijn/seed-wine-bennati/proeven');
  await page.getByLabel('Actiedatum').fill('2026-12-02');
  for (const group of await page.getByRole('group').all()) await group.getByRole('button').first().click();
  await page.getByRole('button', { name: 'Proefnotitie bewaren', exact: true }).click();
  await expect(page).toHaveURL(/\/seed-wine-bennati$/);
  await page.goto('/kelder/geschiedenis?wijn=seed-wine-bennati');
  await page.getByRole('button', { name: 'Alles wissen', exact: true }).click();
  await page.getByRole('group').getByRole('button', { name: 'Geproefd', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  await page.reload();
  await page.getByRole('button', { name: 'Alles wissen', exact: true }).click();
  await page.getByRole('group').getByRole('button', { name: 'Geproefd', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  const notes = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!).wines[1].notes);
  expect(notes).toContain(legacyNote);
  expect(notes).toContain('Proefnotitie 2/12/2026');
});


test('storage failure keeps stock and immutable history intact', async ({ page }) => {
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: null }));
  page.on('dialog', dialog => dialog.accept());
  await page.goto('/kelder/wijn/seed-wine-bennati');
  await expect(page.getByText('×6', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'viniq-cellar-v1') throw new Error('Synthetic storage failure');
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: '🍷 Opgedronken', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Synthetic storage failure' })).toBeVisible();
  await expect(page.getByText('×6', { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!));
  expect(saved).toEqual(makeInitialCellar());
});
