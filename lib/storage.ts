/**
 * VinIQ v1 — Storage layer
 * Phase 1: In-memory placeholder. Supabase implemented in Phase 2.
 * All functions are async so the API signature won't change when Supabase is added.
 */

import type {
  Wine,
  Bottle,
  Acquisition,
  MarketValuation,
  BottleEvent,
  WineWithCount,
  CellarSummary,
  DrinkWindowStatus,
  RackGrid,
  RackRow,
  RackCol,
} from './types';
import { genId } from './utils';
import { actionDate } from './action-date';
import { extractTastings } from './taste-profile';
import { appendReferencePrices, type ResearchedPrice } from './reference-prices';
import { makeInitialCellar } from './initial-cellar';
import { deriveDrinkWindowStatus, getDrinkWindow } from './utils';

// ─── IN-MEMORY STORE (Phase 1 placeholder) ──────────────────────────────────

let _wines: Wine[] = [];
let _bottles: Bottle[] = [];
let _acquisitions: Acquisition[] = [];
let _valuations: MarketValuation[] = [];
let _events: BottleEvent[] = [];

// Browser-local persistence. Initial inventory is installed once per browser.
// This is not a cloud database and does not synchronise between devices.
const STORAGE_KEY = 'viniq-cellar-v1';
let loaded = false;
function ensureLoaded() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const snapshot = raw ? JSON.parse(raw) : makeInitialCellar();
    _wines = snapshot.wines ?? [];
    _bottles = snapshot.bottles ?? [];
    _acquisitions = snapshot.acquisitions ?? [];
    _valuations = snapshot.valuations ?? [];
    _events = snapshot.events ?? [];
    if (!raw) {
      save();
      window.localStorage.setItem('viniq-cloud-seed', '1');
      window.localStorage.removeItem('viniq-cloud-dirty');
    }
  } catch (error) {
    // Do not overwrite an unreadable existing snapshot.
    loaded = false;
    throw new Error('VinIQ kan de lokale wijnkelder niet lezen. Gegevens zijn niet overschreven.', { cause: error });
  }
}
function save() {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
    wines:_wines,bottles:_bottles,acquisitions:_acquisitions,valuations:_valuations,events:_events,
  }));
  window.localStorage.removeItem('viniq-cloud-seed');
  window.localStorage.setItem('viniq-cloud-dirty', '1');
  window.dispatchEvent(new Event('viniq-cellar-changed'));
}

// ─── WINES ──────────────────────────────────────────────────────────────────

export async function getWines(): Promise<Wine[]> {
  ensureLoaded();
  return [..._wines];
}

export async function getWine(id: string): Promise<Wine | null> {
  ensureLoaded();
  return _wines.find(w => w.id === id) ?? null;
}

export async function insertWine(wine: Omit<Wine, 'id' | 'addedAt'>): Promise<Wine> {
  ensureLoaded();
  const record: Wine = { ...wine, id: genId('wine'), addedAt: new Date().toISOString() };
  _wines = [record, ..._wines];
  save();
  return record;
}

export async function updateWine(id: string, updates: Partial<Wine>): Promise<void> {
  ensureLoaded();
  _wines = _wines.map(w => w.id === id ? { ...w, ...updates } : w);
  save();
}

export async function deleteWine(id: string): Promise<void> {
  ensureLoaded();
  _wines = _wines.filter(w => w.id !== id);
  _bottles = _bottles.filter(b => b.wineId !== id);
  _acquisitions = _acquisitions.filter(a => a.wineId !== id);
  _valuations = _valuations.filter(v => v.wineId !== id);
  save();
}

// ─── BOTTLES ────────────────────────────────────────────────────────────────

export async function getBottles(wineId?: string): Promise<Bottle[]> {
  ensureLoaded();
  if (wineId) return _bottles.filter(b => b.wineId === wineId);
  return [..._bottles];
}

export async function getBottle(id: string): Promise<Bottle | null> {
  ensureLoaded();
  return _bottles.find(b => b.id === id) ?? null;
}

export async function insertBottle(bottle: Omit<Bottle, 'id' | 'addedAt'>): Promise<Bottle> {
  ensureLoaded();
  const record: Bottle = { ...bottle, id: genId('bottle'), addedAt: new Date().toISOString() };
  _bottles = [record, ..._bottles];
  save();
  return record;
}

export async function updateBottle(id: string, updates: Partial<Bottle>): Promise<void> {
  ensureLoaded();
  _bottles = _bottles.map(b => b.id === id ? { ...b, ...updates } : b);
  save();
}

export async function deleteBottle(id: string): Promise<void> {
  ensureLoaded();
  _bottles = _bottles.filter(b => b.id !== id);
  save();
}

export async function getBottleCount(wineId: string): Promise<number> {
  ensureLoaded();
  return _bottles.filter(b => b.wineId === wineId).length;
}

// ─── ACQUISITIONS ────────────────────────────────────────────────────────────

export async function getAcquisitions(wineId?: string): Promise<Acquisition[]> {
  ensureLoaded();
  if (wineId) return _acquisitions.filter(a => a.wineId === wineId);
  return [..._acquisitions];
}

export async function insertAcquisition(acq: Omit<Acquisition, 'id' | 'createdAt'>): Promise<Acquisition> {
  ensureLoaded();
  const record: Acquisition = { ...acq, id: genId('acq'), createdAt: new Date().toISOString() };
  _acquisitions = [record, ..._acquisitions];
  save();
  return record;
}

// ─── MARKET VALUATIONS ───────────────────────────────────────────────────────

export async function getLatestValuation(wineId: string): Promise<MarketValuation | null> {
  ensureLoaded();
  const vals = _valuations
    .filter(v => v.wineId === wineId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return vals[0] ?? null;
}

export async function insertValuation(val: Omit<MarketValuation, 'id' | 'updatedAt'>): Promise<MarketValuation> {
  ensureLoaded();
  const record: MarketValuation = { ...val, id: genId('val'), updatedAt: new Date().toISOString() };
  _valuations = [record, ..._valuations];
  save();
  return record;
}

// ─── EVENTS ─────────────────────────────────────────────────────────────────

export async function getEvents(wineId?: string): Promise<BottleEvent[]> {
  ensureLoaded();
  const events = wineId ? _events.filter(e => e.wineId === wineId) : [..._events];
  return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export async function insertEvent(event: Omit<BottleEvent, 'id' | 'timestamp'>): Promise<BottleEvent> {
  ensureLoaded();
  const record: BottleEvent = { ...event, id: genId('evt'), timestamp: new Date().toISOString() };
  _events = [record, ..._events];
  save();
  return record;
}

// ─── DERIVED / COMPOSED ─────────────────────────────────────────────────────

export async function getWineWithCount(id: string): Promise<WineWithCount | null> {
  ensureLoaded();
  const wine = await getWine(id);
  if (!wine) return null;
  const count = await getBottleCount(id);
  const valuation = await getLatestValuation(id);
  const window = getDrinkWindow(wine);
  return {
    ...wine,
    bottleCount: count,
    latestMarketValue: valuation?.valuePerBottle,
    drinkWindowStatus: deriveDrinkWindowStatus(window.from, window.to),
  };
}

export async function getAllWinesWithCount(): Promise<WineWithCount[]> {
  ensureLoaded();
  const wines = await getWines();
  return Promise.all(wines.map(w => getWineWithCount(w.id) as Promise<WineWithCount>));
}

export async function getCellarSummary(): Promise<CellarSummary> {
  ensureLoaded();
  const wines = await getAllWinesWithCount();
  const bottles = await getBottles();

  const bottlesInRack = bottles.filter(b => b.location.type === 'rack').length;
  const bottlesOutside = bottles.filter(b => b.location.type === 'outside').length;

  const purchaseValue = wines.reduce((sum, w) => sum + w.avgPurchasePrice * w.bottleCount, 0);
  const valuedWines = wines.filter(w => w.latestMarketValue !== undefined);
  const valuedBottles = valuedWines.reduce((sum, w) => sum + w.bottleCount, 0);
  const marketValue = valuedWines.reduce((sum, w) => sum + w.latestMarketValue! * w.bottleCount, 0);

  return {
    totalBottles: bottles.length,
    uniqueWines: wines.filter(w => w.bottleCount > 0).length,
    bottlesInRack,
    bottlesOutsideRack: bottlesOutside,
    rackCapacity: 24,
    purchaseValue,
    marketValue,
    valuedBottles,
    valueDifference: valuedBottles === bottles.length ? marketValue - purchaseValue : 0,
  };
}

export async function getRackGrid(): Promise<RackGrid> {
  ensureLoaded();
  const bottles = await getBottles();
  const rackBottles = bottles.filter(b => b.location.type === 'rack');

  const grid: Partial<RackGrid> = {};
  const rows: RackRow[] = ['A', 'B', 'C', 'D'];

  for (const row of rows) {
    (grid as Record<RackRow, unknown>)[row] = {};
  }

  for (const bottle of rackBottles) {
    const loc = bottle.location as { type: 'rack'; row: RackRow; col: RackCol };
    const wine = _wines.find(w => w.id === bottle.wineId);
    if (wine) {
      (grid[loc.row] as Record<RackCol, unknown>)[loc.col] = { ...bottle, wine };
    }
  }

  return grid as RackGrid;
}

// ─── KNOWN RETAILERS ─────────────────────────────────────────────────────────

export async function getKnownRetailers(): Promise<string[]> {
  ensureLoaded();
  const seen = new Map<string, { name: string; lastUsed: string }>();
  for (const acq of _acquisitions) {
    const raw = acq.retailer?.trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const current = seen.get(key);
    if (!current || acq.date > current.lastUsed) {
      seen.set(key, { name: raw, lastUsed: acq.date });
    }
  }
  return [...seen.values()]
    .sort((a, b) => b.lastUsed.localeCompare(a.lastUsed))
    .map(v => v.name);
}

/** Safe inventory mutations. Bottle stock and event history are updated together. */
export async function addBottleToCellar(wineId: string, location: Bottle['location'], pricePerBottle: number, gift: boolean, quantity = 1, date?: string): Promise<void> {
  ensureLoaded();
  if (!_wines.some(w => w.id === wineId)) throw new Error('Wijn niet gevonden');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Error('Aantal moet tussen 1 en 99 liggen');
  if (!Number.isFinite(pricePerBottle) || pricePerBottle < 0) throw new Error('Ongeldige prijs');
  assertFreeLocation(location);
  const occurredOn = actionDate(date);
  const now = new Date().toISOString();
  const acquisitionId = genId('acq');
  const unitPrice = gift ? 0 : pricePerBottle;
  const acquisition: Acquisition = { id: acquisitionId, wineId, type: gift ? 'gift' : 'purchased', quantity, pricePerBottle: unitPrice, date: occurredOn, createdAt: now };
  const bottles: Bottle[] = Array.from({ length: quantity }, (_, i) => ({
    id: genId('bottle'), wineId, acquisitionId, location: i === 0 ? location : { type: 'outside' as const }, addedAt: now,
  }));
  const events: BottleEvent[] = bottles.map(b => ({ id: genId('evt'), wineId, bottleId: b.id, type: gift ? 'received_gift' : 'purchased', note: gift ? 'Cadeau gekregen' : `${unitPrice.toFixed(2)} EUR per fles`, toLocation: b.location, occurredOn, timestamp: now }));
  const acquisitions = [..._acquisitions, acquisition];
  const paid = acquisitions.filter(a => a.wineId === wineId && a.type === 'purchased');
  const total = paid.reduce((sum,a) => sum + a.quantity, 0);
  const avg = total ? paid.reduce((sum,a) => sum + a.quantity * a.pricePerBottle, 0) / total : 0;
  const wines = _wines.map(w => w.id === wineId ? { ...w, avgPurchasePrice: avg } : w);
  const next = { wines, bottles: [..._bottles, ...bottles], acquisitions, valuations: _valuations, events: [..._events, ...events] };
  commitDiarySnapshot(next);
}

function assertFreeLocation(location: Bottle['location'], excludeBottleId?: string) {
  if (location.type !== 'rack') return;
  if (!['A','B','C','D'].includes(location.row) || ![1,2,3,4,5,6].includes(location.col)) throw new Error('Ongeldige rekpositie');
  if (_bottles.some(b => b.id !== excludeBottleId && b.location.type === 'rack' && b.location.row === location.row && b.location.col === location.col)) {
    throw new Error('Deze rekpositie is al bezet');
  }
}

export async function moveCellarBottle(bottleId: string, location: Bottle['location'], date?: string): Promise<void> {
  ensureLoaded();
  const occurredOn = actionDate(date);
  const bottle = _bottles.find(b => b.id === bottleId);
  if (!bottle) throw new Error('Fles niet gevonden');
  assertFreeLocation(location, bottleId);
  if (JSON.stringify(bottle.location) === JSON.stringify(location)) return;
  commitDiarySnapshot({ ...exportLocalCellarSnapshot(),
    bottles: _bottles.map(b => b.id === bottleId ? { ...b, location } : b),
    events: [..._events, { id: genId('evt'), wineId: bottle.wineId, bottleId, type: 'moved', fromLocation: bottle.location, toLocation: location, occurredOn, timestamp: new Date().toISOString() }],
  });
}

export async function removeCellarBottle(bottleId: string, reason: 'drank' | 'gifted_away', date?: string): Promise<void> {
  ensureLoaded();
  const occurredOn = actionDate(date);
  const bottle = _bottles.find(b => b.id === bottleId);
  if (!bottle) throw new Error('Fles niet gevonden');
  commitDiarySnapshot({ ...exportLocalCellarSnapshot(),
    bottles: _bottles.filter(b => b.id !== bottleId),
    events: [..._events, { id: genId('evt'), wineId: bottle.wineId, bottleId, type: reason, fromLocation: bottle.location, occurredOn, timestamp: new Date().toISOString() }],
  });
}


// ─── CLOUD MIGRATION PREPARATION ─────────────────────────────────────────────
// Local data remains the source of truth until authenticated cloud sync is enabled.
// Never silently replace an existing browser cellar with server seed data.

export type CellarSnapshot = {
  wines: Wine[];
  bottles: Bottle[];
  acquisitions: Acquisition[];
  valuations: MarketValuation[];
  events: BottleEvent[];
};

export function exportLocalCellarSnapshot(): CellarSnapshot {
  ensureLoaded();
  return {
    wines: [..._wines],
    bottles: [..._bottles],
    acquisitions: [..._acquisitions],
    valuations: [..._valuations],
    events: [..._events],
  };
}

/** Explicit import only. Validate references and rack collisions before touching storage. */
export function importCellarSnapshot(snapshot: CellarSnapshot): void {
  ensureLoaded();
  if (!snapshot || !Array.isArray(snapshot.wines) || !Array.isArray(snapshot.bottles) ||
      !Array.isArray(snapshot.acquisitions) || !Array.isArray(snapshot.valuations) ||
      !Array.isArray(snapshot.events)) {
    throw new Error('Ongeldig wijnkelderbestand');
  }
  // Reject corrupt or ambiguous cloud migrations before touching the local copy.
  const arrays = [snapshot.wines, snapshot.bottles, snapshot.acquisitions, snapshot.valuations, snapshot.events];
  if (arrays.some(items => items.length > 100000)) throw new Error('Back-up is te groot');
  for (const items of arrays) {
    const ids = new Set<string>();
    for (const item of items) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)) {
        throw new Error('Ongeldige of dubbele record-ID in back-up');
      }
      ids.add(item.id);
    }
  }
  const wineIds = new Set(snapshot.wines.map(w => w.id));
  const acquisitionIds = new Set(snapshot.acquisitions.map(a => a.id));
  const occupied = new Set<string>();
  for (const acquisition of snapshot.acquisitions) {
    if (!wineIds.has(acquisition.wineId)) throw new Error('Aankoop verwijst naar onbekende wijn');
  }
  for (const valuation of snapshot.valuations) {
    if (!wineIds.has(valuation.wineId)) throw new Error('Waardering verwijst naar onbekende wijn');
  }
  for (const event of snapshot.events) {
    if (!wineIds.has(event.wineId)) throw new Error('Historiek verwijst naar onbekende wijn');
  }
  for (const bottle of snapshot.bottles) {
    if (!wineIds.has(bottle.wineId)) throw new Error('Fles verwijst naar een onbekende wijn');
    if (!acquisitionIds.has(bottle.acquisitionId)) throw new Error('Fles verwijst naar een onbekende aankoop');
    if (!bottle.location || (bottle.location.type !== 'rack' && bottle.location.type !== 'outside')) {
      throw new Error('Ongeldige fleslocatie');
    }
    if (bottle.location.type === 'rack') {
      const { row, col } = bottle.location;
      if (!['A','B','C','D'].includes(row) || ![1,2,3,4,5,6].includes(col)) throw new Error('Ongeldige rekpositie');
      const key = `${row}${col}`;
      if (occupied.has(key)) throw new Error('Dubbele rekpositie: ' + key);
      occupied.add(key);
    }
  }
  // Persist atomically to browser storage before switching in-memory state.
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  _wines = [...snapshot.wines];
  _bottles = [...snapshot.bottles];
  _acquisitions = [...snapshot.acquisitions];
  _valuations = [...snapshot.valuations];
  _events = [...snapshot.events];
  window.localStorage.setItem('viniq-cloud-dirty', '1');
  window.dispatchEvent(new Event('viniq-cellar-changed'));
}

/**
 * Create a wine and its initial purchase/gift as one browser-local transaction.
 * Never create a wine without its bottles, acquisition and event history.
 */
export async function addNewWineToCellar(input: {
  producer: string;
  wineName: string;
  vintage: number | null;
  country: string;
  region: string;
  appellation: string;
  color: Wine['color'];
  grapes: string[];
  bottleSizeML: Wine['bottleSizeML'];
  quantity: number;
  pricePerBottle: number;
  gift: boolean;
  date?: string;
  location: Bottle['location'];
}): Promise<string> {
  ensureLoaded();
  const occurredOn = actionDate(input.date);
  const producer = input.producer.trim();
  const wineName = input.wineName.trim();
  if (!producer || !wineName) throw new Error('Vul producent en wijnnaam in');
  if (input.vintage !== null && (!Number.isInteger(input.vintage) || input.vintage < 1800 || input.vintage > new Date().getFullYear() + 1)) {
    throw new Error('Ongeldig oogstjaar');
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 99) throw new Error('Aantal moet tussen 1 en 99 liggen');
  if (!Number.isFinite(input.pricePerBottle) || input.pricePerBottle < 0) throw new Error('Ongeldige aankoopprijs');
  if (!['red', 'white', 'rosé', 'sparkling', 'other'].includes(input.color)) throw new Error('Ongeldig wijntype');
  if (![375, 500, 750, 1500].includes(input.bottleSizeML)) throw new Error('Ongeldig flesformaat');
  if (_wines.some(w => w.producer.trim().toLowerCase() === producer.toLowerCase() &&
      w.wineName.trim().toLowerCase() === wineName.toLowerCase() && w.vintage === input.vintage)) {
    throw new Error('Deze wijn bestaat al. Voeg een fles toe via de bestaande wijn.');
  }
  if (!input.location || (input.location.type !== 'outside' && input.location.type !== 'rack')) throw new Error('Ongeldige locatie');
  assertFreeLocation(input.location);
  const now = new Date().toISOString();
  const wineId = genId('wine');
  const acquisitionId = genId('acq');
  const unitPrice = input.gift ? 0 : input.pricePerBottle;
  const wine: Wine = {
    id: wineId, producer, wineName, vintage: input.vintage,
    country: input.country.trim(), region: input.region.trim(), appellation: input.appellation.trim(),
    color: input.color, grapes: input.grapes.map(g => g.trim()).filter(Boolean),
    bottleSizeML: input.bottleSizeML, personalRating: 0, avgPurchasePrice: unitPrice, addedAt: now,
  };
  const acquisition: Acquisition = {
    id: acquisitionId, wineId, type: input.gift ? 'gift' : 'purchased',
    quantity: input.quantity, pricePerBottle: unitPrice, date: occurredOn, createdAt: now,
  };
  const bottles: Bottle[] = Array.from({ length: input.quantity }, (_, index) => ({
    id: genId('bottle'), wineId, acquisitionId,
    // Only one bottle can occupy a rack slot; additional bottles remain outside.
    location: index === 0 ? input.location : { type: 'outside' as const },
    addedAt: now,
  }));
  const events: BottleEvent[] = bottles.map(b => ({
    id: genId('evt'), wineId, bottleId: b.id,
    type: input.gift ? 'received_gift' : 'purchased',
    note: input.gift ? 'Cadeau gekregen' : `${unitPrice.toFixed(2)} EUR per fles`,
    toLocation: b.location, occurredOn, timestamp: now,
  }));
  const next = {
    wines: [..._wines, wine],
    bottles: [..._bottles, ...bottles],
    acquisitions: [..._acquisitions, acquisition],
    valuations: _valuations,
    events: [..._events, ...events],
  };
  commitDiarySnapshot(next);
  return wineId;
}

/** Only update the editable drink window; never touch bottle stock or history. */
export async function setWineDrinkWindow(id: string, from?: number, to?: number): Promise<void> {
  ensureLoaded();
  if (!_wines.some(w => w.id === id)) throw new Error('Wijn niet gevonden');
  const valid = (n: number | undefined) => n === undefined || (Number.isInteger(n) && n >= 1800 && n <= 2200);
  if (!valid(from) || !valid(to) || (from !== undefined && to !== undefined && from > to)) {
    throw new Error('Ongeldig drinkvenster');
  }
  const next = _wines.map(w => w.id === id ? { ...w, drinkFrom: from, drinkTo: to } : w);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
    wines: next, bottles: _bottles, acquisitions: _acquisitions,
    valuations: _valuations, events: _events,
  }));
  _wines = next;
  window.localStorage.setItem('viniq-cloud-dirty', '1');
  window.dispatchEvent(new Event('viniq-cellar-changed'));
}

/** Additive format only. Back up the untouched browser snapshot once, before the first diary write.
 * Persist first, then switch memory; quota errors never apply half a bottle/tasting/price action.
 */
function commitDiarySnapshot(next: CellarSnapshot): void {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw && !window.localStorage.getItem('viniq-before-diary-v1')) {
    window.localStorage.setItem('viniq-before-diary-v1', raw);
  }
  importCellarSnapshot(next);
}

export async function saveWineTasting(wineId: string, entry: string, score: number, date: string): Promise<void> {
  ensureLoaded();
  const occurredOn = actionDate(date);
  const wine = _wines.find(w => w.id === wineId);
  if (!wine) throw new Error('Wijn niet gevonden');
  if (!Number.isInteger(score) || score < 1 || score > 10 || !entry.trim()) throw new Error('Ongeldige proefnotitie');
  const tastingIndex = extractTastings(wine).length;
  commitDiarySnapshot({ ...exportLocalCellarSnapshot(),
    wines: _wines.map(w => w.id === wineId ? { ...w, personalRating: score, notes: [w.notes?.trim(), entry].filter(Boolean).join('\n\n') } : w),
    events: [..._events, { id: genId('evt'), wineId, type: 'tasted', occurredOn, tastingIndex, note: entry, timestamp: new Date().toISOString() }],
  });
}

/** Merge into the current snapshot after the network request: never restore an old stock snapshot. */
export function applyRefreshedPrice(price: ResearchedPrice, checkedAt: string, expectedWine: Pick<Wine, 'id' | 'producer' | 'wineName'>): void {
  ensureLoaded();
  const wine = _wines.find(w => w.id === expectedWine.id);
  if (!wine || wine.producer !== expectedWine.producer || wine.wineName !== expectedWine.wineName) throw new Error('Wijn is intussen gewijzigd; prijs niet toegepast.');
  commitDiarySnapshot(appendReferencePrices(exportLocalCellarSnapshot(), [price], checkedAt));
}
