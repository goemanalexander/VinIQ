'use client';
import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { applyRefreshedPrice, exportLocalCellarSnapshot } from '@/lib/storage';
import type { ResearchedPrice } from '@/lib/reference-prices';

type Result = { wine: string; updated: boolean; message: string };
export default function MarketValueRefresh({ onUpdated }: { onUpdated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState('');
  const running = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function refresh() {
    if (running.current) return;
    running.current = true; setBusy(true); setResults(null); setError('');
    const abort = new AbortController(); controller.current = abort;
    try {
      const snapshot = exportLocalCellarSnapshot();
      const wines = snapshot.wines.filter(w => snapshot.bottles.some(b => b.wineId === w.id));
      const completed: Result[] = [];
      setProgress({ done: 0, total: wines.length });
      let index = 0;
      const worker = async () => {
        while (index < wines.length && !abort.signal.aborted) {
          const wine = wines[index++];
          const label = `${wine.producer} — ${wine.wineName} ${wine.vintage ?? 'N.V.'}`;
          const valuation = snapshot.valuations.filter(v => v.wineId === wine.id && v.sourceUrl).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))[0];
          try {
            if (!valuation?.sourceUrl) throw new Error('Nog geen gekoppelde prijsbron; waarde niet vernieuwd.');
            const response = await fetch('/api/market-prices', { method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ wine: { id: wine.id, producer: wine.producer, wineName: wine.wineName, vintage: wine.vintage, bottleSizeML: wine.bottleSizeML }, sourceUrl: valuation.sourceUrl }),
              signal: AbortSignal.any([abort.signal, AbortSignal.timeout(20000)]),
            });
            const data = await response.json() as { price?: ResearchedPrice; checkedAt?: string; message?: string };
            if (!response.ok || !data.price || !data.checkedAt) throw new Error(data.message || 'Prijsbron niet bereikbaar; vorige waarde behouden.');
            if (data.price.wineId !== wine.id || data.price.vintage !== wine.vintage || data.price.bottleSizeML !== wine.bottleSizeML) throw new Error('Prijs past niet bij deze wijn; vorige waarde behouden.');
            if (abort.signal.aborted) return;
            applyRefreshedPrice(data.price, data.checkedAt, wine);
            completed.push({ wine: label, updated: true, message: 'Prijs en opzoekdatum vernieuwd.' });
            onUpdated();
          } catch (e) {
            if (abort.signal.aborted) return;
            completed.push({ wine: label, updated: false, message: e instanceof Error ? e.message : 'Niet vernieuwd; vorige waarde behouden.' });
          }
          setProgress({ done: completed.length, total: wines.length });
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (!abort.signal.aborted) setResults(completed);
    } catch (e) {
      if (!abort.signal.aborted) setError(e instanceof Error ? e.message : 'Vernieuwen mislukt.');
    } finally {
      running.current = false;
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  const updated = results?.filter(r => r.updated).length ?? 0;
  return <div className="mb-3 space-y-2">
    <button type="button" disabled={busy} onClick={() => void refresh()}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm font-medium text-gold-300 disabled:opacity-50">
      <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
      {busy ? `Prijzen controleren… ${progress.done}/${progress.total}` : 'Marktwaarde vernieuwen'}
    </button>
    <p className="text-xs text-cream-300/60">Controleert de gekoppelde prijsbronnen voor je hele kelder. Alleen bevestigde prijzen voor dezelfde jaargang en flesmaat worden bijgewerkt.</p>
    {busy && <p role="status" className="text-xs text-cream-300/70">Laat dit scherm open tijdens het vernieuwen.</p>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    {results && <div className="rounded-lg bg-navy-800 p-3 text-xs text-cream-200">
      <p role="status">{updated} van {results.length} wijnen vernieuwd.{results.length > updated ? ' Overige waarden en opzoekdatums zijn behouden; onbekende waarden blijven onbekend.' : ''}</p>
      {results.length > updated && <details className="mt-2"><summary className="cursor-pointer text-gold-300">Niet vernieuwde wijnen bekijken</summary>
        <ul className="mt-2 space-y-2">{results.filter(r => !r.updated).map(r => <li key={r.wine}><p className="font-medium">{r.wine}</p><p className="text-cream-300/70">{r.message}</p></li>)}</ul>
      </details>}
    </div>}
  </div>;
}
