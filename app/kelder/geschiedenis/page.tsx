'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import Card from '@/components/Card';
import { exportLocalCellarSnapshot } from '@/lib/storage';
import type { BottleEvent, BottleEventType, Wine } from '@/lib/types';
import { formatLocation } from '@/lib/utils';
import { cellarDiary, diaryDate, DIARY_LABELS, DIARY_TYPES } from '@/lib/cellar-diary';
import { displayActionDate } from '@/lib/action-date';
import { useGuestView } from '@/components/GuestView';

export default function GeschiedenisPage() {
  const { guest } = useGuestView();
  const [events, setEvents] = useState<BottleEvent[]>([]);
  const [wines, setWines] = useState<Wine[]>([]);
  const [selected, setSelected] = useState<BottleEventType[]>(DIARY_TYPES);
  const [wineId, setWineId] = useState('');
  const [error, setError] = useState('');
  const refresh = useCallback(() => {
    try {
      const snapshot = exportLocalCellarSnapshot();
      setEvents(cellarDiary(snapshot)); setWines(snapshot.wines);
    } catch { setError('Het dagboek kon niet worden geladen. Je gegevens zijn niet gewijzigd.'); }
  }, []);
  useEffect(() => {
    setWineId(new URLSearchParams(window.location.search).get('wijn') || '');
    refresh();
    window.addEventListener('viniq-cellar-changed', refresh);
    return () => window.removeEventListener('viniq-cellar-changed', refresh);
  }, [refresh]);
  const filtered = events.filter(e => selected.includes(e.type) && (!wineId || e.wineId === wineId));
  const days = [...new Set(filtered.map(diaryDate))];
  return <>
    <PageHeader title="Kelderdagboek" back backHref="/" />
    <div className="space-y-4 px-5 pt-5 pb-8">
      {guest ? <Card><p className="text-sm text-cream-200">Je dagboek is privé. Schakel de gastweergave uit om het te bekijken.</p></Card> : <>
        <p className="text-sm text-cream-300/70">Wat je met je flessen deed, op de dag van de actie. Je kunt meerdere filters tegelijk kiezen.</p>
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-cream-100" id="diary-filters">Soort actie</p>
            <div className="flex gap-3 text-xs text-gold-300">
              <button type="button" onClick={() => setSelected(DIARY_TYPES)}>Alles selecteren</button>
              <button type="button" onClick={() => setSelected([])}>Alles wissen</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="diary-filters">
            {DIARY_TYPES.map(type => <button key={type} type="button" aria-pressed={selected.includes(type)}
              onClick={() => setSelected(old => old.includes(type) ? old.filter(t => t !== type) : [...old, type])}
              className={`rounded-lg border px-3 py-2 text-sm ${selected.includes(type) ? 'border-gold-500 bg-gold-500/20 text-gold-300' : 'border-cream-300/20 text-cream-300/70'}`}>
              {DIARY_LABELS[type]}
            </button>)}
          </div>
          <div><label htmlFor="diary-wine" className="block text-xs text-cream-300/70">Wijn</label>
            <select id="diary-wine" value={wineId} onChange={e => setWineId(e.target.value)} className="mt-1 w-full min-w-0 rounded-lg bg-navy-800 p-3 text-base text-cream-100">
              <option value="">Alle wijnen</option>
              {wines.map(w => <option key={w.id} value={w.id}>{w.producer} — {w.wineName} {w.vintage ?? 'N.V.'}</option>)}
            </select>
          </div>
        </Card>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <p role="status" className="text-xs text-cream-300/60">{filtered.length} gebeurtenissen</p>
        {!selected.length ? <Card><p className="text-sm text-cream-200">Kies minstens één soort actie.</p></Card> : !filtered.length ? <Card><p className="text-sm text-cream-200">Geen gebeurtenissen voor deze filters.</p></Card> : days.map(day => <section key={day} aria-label={displayActionDate(day)}>
          <h2 className="mb-2 font-display text-base text-gold-300">{displayActionDate(day)}</h2>
          <Card className="divide-y divide-gold-500/10 p-2">
            {filtered.filter(e => diaryDate(e) === day).map(event => {
              const wine = wines.find(w => w.id === event.wineId);
              return <article key={event.id} className="space-y-1 p-3">
                <h3 className="text-sm font-semibold text-cream-100">{DIARY_LABELS[event.type] ?? event.type}</h3>
                <Link href={`/kelder/wijn/${event.wineId}`} className="block text-sm text-gold-300">{wine ? `${wine.producer} — ${wine.wineName} ${wine.vintage ?? 'N.V.'}` : 'Onbekende wijn'}</Link>
                {event.fromLocation && <p className="text-xs text-cream-300/70">Van: {formatLocation(event.fromLocation)}</p>}
                {event.toLocation && <p className="text-xs text-cream-300/70">Naar: {formatLocation(event.toLocation)}</p>}
                {event.note && <p className="whitespace-pre-line text-xs text-cream-300/70">{event.note}</p>}
                {event.bottleId && <details className="text-xs text-cream-300/50"><summary>Flesgegevens</summary><p className="break-all">Fles-ID: {event.bottleId}</p></details>}
                {!event.id.startsWith('legacy-tasting:') && <p className="text-[11px] text-cream-300/40">Geregistreerd op {new Date(event.timestamp).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels' })}</p>}
              </article>;
            })}
          </Card>
        </section>)}
      </>}
    </div>
  </>;
}
