import type { CellarSnapshot } from './storage';
import type { BottleEvent, BottleEventType } from './types';
import { extractTastings } from './taste-profile';
import { todayInBelgium, validCalendarDate } from './action-date';

export const DIARY_LABELS: Record<BottleEventType, string> = {
  purchased: 'Gekocht', received_gift: 'Cadeau gekregen', drank: 'Gedronken', gifted_away: 'Weggegeven',
  moved: 'Verplaatst', tasted: 'Geproefd', inventory_correction: 'Voorraad gecorrigeerd', market_value_updated: 'Marktwaarde vernieuwd',
};
export const DIARY_TYPES = Object.keys(DIARY_LABELS) as BottleEventType[];

/** Legacy notes are projected into the diary; no writes or invented bottle/purchase dates. */
export function cellarDiary(snapshot: CellarSnapshot): BottleEvent[] {
  const events = [...snapshot.events];
  for (const wine of snapshot.wines) {
    extractTastings(wine).forEach((tasting, index) => {
      if (events.some(e => e.wineId === wine.id && e.type === 'tasted' && e.tastingIndex === index)) return;
      const parts = tasting.date?.split('/');
      const date = parts?.length === 3 ? `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}` : '';
      if (!validCalendarDate(date)) return;
      events.push({ id: `legacy-tasting:${wine.id}:${index}`, wineId: wine.id, type: 'tasted',
        occurredOn: date, timestamp: date + 'T12:00:00.000Z', tastingIndex: index,
        note: [`${tasting.score}/10`, tasting.color, tasting.texture, tasting.acidity, tasting.extra].filter(Boolean).join(' · ') });
    });
  }
  return events.sort((a, b) => diaryDate(b).localeCompare(diaryDate(a)) || b.timestamp.localeCompare(a.timestamp) || a.id.localeCompare(b.id));
}
export function diaryDate(event: BottleEvent): string {
  return event.occurredOn || todayInBelgium(new Date(event.timestamp));
}
