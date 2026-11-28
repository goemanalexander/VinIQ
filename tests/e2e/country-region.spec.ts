import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: null }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/kelder/toevoegen');
});

test('country filters regions and switching countries clears the previous region', async ({ page }) => {
  const country = page.getByLabel('Land', { exact: true });
  const region = page.getByLabel('Regio', { exact: true });
  await expect(region).toBeDisabled();
  await country.selectOption('Italië');
  await expect(region).toBeEnabled();
  await expect(region.locator('option[value="Veneto"]')).toHaveCount(1);
  await expect(region.locator('option[value="Bordeaux"]')).toHaveCount(0);
  await region.selectOption('Veneto');
  await country.selectOption('Frankrijk');
  await expect(region).toHaveValue('');
  await expect(region.locator('option[value="Veneto"]')).toHaveCount(0);
  await region.selectOption('Bordeaux');
  await page.getByLabel('Producent *').fill('Testdomein regio');
  await page.getByLabel('Naam van de wijn *').fill('Landkeuze test');
  await page.getByLabel('Cadeau gekregen').check();
  await page.getByRole('button', { name: 'Wijn en flessen toevoegen' }).click();
  await expect(page).toHaveURL(/\/kelder\/wijn\/wine-/);
  await page.reload();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!).wines.find((w: { producer: string }) => w.producer === 'Testdomein regio'));
  expect(stored.country).toBe('Frankrijk');
  expect(stored.region).toBe('Bordeaux');
});

test('unlisted regions and countries can be entered and saved without selector tokens', async ({ page }) => {
  const country = page.getByLabel('Land', { exact: true });
  const region = page.getByLabel('Regio', { exact: true });
  await country.selectOption('Frankrijk');
  await region.selectOption('other');
  await page.getByLabel('Naam van de regio', { exact: true }).fill('Cévennes');
  await country.selectOption('other');
  await expect(page.getByLabel('Naam van de regio', { exact: true })).toHaveCount(0);
  await expect(region).toBeDisabled();
  await page.getByLabel('Naam van het land', { exact: true }).fill('Canada');
  await region.selectOption('other');
  await page.getByLabel('Naam van de regio', { exact: true }).fill('Okanagan Valley');
  await page.getByLabel('Producent *').fill('Testdomein eigen land');
  await page.getByLabel('Naam van de wijn *').fill('Eigen herkomst');
  await page.getByLabel('Cadeau gekregen').check();
  await page.getByRole('button', { name: 'Wijn en flessen toevoegen' }).click();
  await expect(page).toHaveURL(/\/kelder\/wijn\/wine-/);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!).wines.find((w: { producer: string }) => w.producer === 'Testdomein eigen land'));
  expect(stored.country).toBe('Canada');
  expect(stored.region).toBe('Okanagan Valley');
});

test('clearing the country also clears custom region and keeps origin optional', async ({ page }) => {
  await page.getByLabel('Land', { exact: true }).selectOption('Portugal');
  await page.getByLabel('Regio', { exact: true }).selectOption('other');
  await page.getByLabel('Naam van de regio', { exact: true }).fill('Eigen streek');
  await page.getByLabel('Land', { exact: true }).selectOption('');
  await expect(page.getByLabel('Regio', { exact: true })).toBeDisabled();
  await expect(page.getByLabel('Naam van de regio', { exact: true })).toHaveCount(0);
  await page.getByLabel('Producent *').fill('Testdomein onbekend');
  await page.getByLabel('Naam van de wijn *').fill('Onbekende herkomst');
  await page.getByLabel('Cadeau gekregen').check();
  await page.getByRole('button', { name: 'Wijn en flessen toevoegen' }).click();
  await expect(page).toHaveURL(/\/kelder\/wijn\/wine-/);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('viniq-cellar-v1')!).wines.find((w: { producer: string }) => w.producer === 'Testdomein onbekend'));
  expect(stored.country).toBe('');
  expect(stored.region).toBe('');
});
