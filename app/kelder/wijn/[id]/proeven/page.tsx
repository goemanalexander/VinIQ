'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PageHeader from '@/components/PageHeader';
import Card from '@/components/Card';
import { getWine, saveWineTasting } from '@/lib/storage';
import type { Wine } from '@/lib/types';
import { useGuestView } from '@/components/GuestView';

import ActionDateField from '@/components/ActionDateField';
import { todayInBelgium, displayActionDate, actionDate } from '@/lib/action-date';

const questions = [
  { label: '1. Hoe lekker vind je deze wijn?', choices: ['Heerlijk', 'Lekker', 'Gewoon oké', 'Niet mijn ding'] },
  { label: '2. Hoe zuur smaakt hij?', choices: ['Helemaal niet', 'Een beetje', 'Te zuur'] },
  { label: '3. Welke kleur geef je de smaak?', multiple: true, choices: ['Licht rood', 'Donker rood', 'Bordeaux', 'Bruin', 'Oranje', 'Geel', 'Groen', 'Blauw', 'Paars', 'Roze', 'Anders / weet ik niet'] },
  { label: '4. Hoe voelt hij in je mond?', multiple: true, choices: ['Licht / waterig', 'Zacht / rond', 'Boterig', 'Vol / krachtig', 'Droog / stroef', 'Weet ik niet'] },
  { label: '5. Zou je hem opnieuw kopen?', choices: ['Zeker!', 'Misschien', 'Nee'] },
];
export default function ProevenPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const { guest } = useGuestView();
  const [date, setDate] = useState(todayInBelgium);
  const [busy, setBusy] = useState(false);
  const [wine, setWine] = useState<Wine | null>(null);
  const [answers, setAnswers] = useState<string[][]>(() => questions.map(() => []));
  const [rating, setRating] = useState('8');
  const [extra, setExtra] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { getWine(params.id).then(setWine); }, [params.id]);
  function choose(index: number, choice: string) {
    setAnswers(old => old.map((selected, i) => {
      if (i !== index) return selected;
      if (!questions[i].multiple) return [choice];
      if (selected.includes(choice)) return selected.filter(value => value !== choice);
      if (/weet ik niet/i.test(choice)) return [choice];
      return [...selected.filter(value => !/weet ik niet/i.test(value)), choice];
    }));
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (guest || !wine || busy) return;
    if (answers.some(a => a.length === 0)) { setError('Beantwoord alle vijf vragen.'); return; }
    const score = Number(rating);
    if (!Number.isFinite(score) || score < 1 || score > 10) { setError('Score moet tussen 1 en 10 liggen.'); return; }
    setError('');
    try {
    actionDate(date);
    setBusy(true);
    const entry = [`Proefnotitie ${displayActionDate(date)} · ${score}/10`,
      ...questions.map((q, i) => `${q.label.slice(3)} ${q.choices.filter(choice => answers[i].includes(choice)).join(' · ')}`), ...(extra.trim() ? [`Extra: ${extra.trim()}`] : [])].join('\n');
    await saveWineTasting(wine.id, entry, score, date);
    router.push(`/kelder/wijn/${wine.id}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Bewaren mislukt'); }
    finally { setBusy(false); }
  }
  if (!wine) return null;
  return <>
    <PageHeader title="Wijn proeven" subtitle={wine.wineName} back backHref={`/kelder/wijn/${wine.id}`} />
    <div className="px-5 py-4">
      {guest ? <p>Schakel de gastweergave uit om proefnotities te bewaren.</p> :
      <form onSubmit={e => void save(e)} className="space-y-4">
        <Card><ActionDateField value={date} onChange={setDate} /></Card>
        {questions.map((q, i) => <Card key={i}>
          <p id={`taste-${i}`} className="mb-1 text-sm font-medium text-cream-100">{q.label}</p>
          <p id={`taste-help-${i}`} className="mb-3 text-xs text-cream-300/60">{q.multiple ? 'Meerdere antwoorden mogelijk. Tik opnieuw om een keuze te verwijderen.' : 'Kies één antwoord.'}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`taste-${i}`} aria-describedby={`taste-help-${i}`}>
            {q.choices.map(choice => <button key={choice} type="button" aria-pressed={answers[i].includes(choice)}
              onClick={() => choose(i, choice)}
              className={`rounded-lg border px-3 py-2 text-sm transition-colors ${answers[i].includes(choice) ? 'border-gold-500 bg-gold-500/20 text-gold-300' : 'border-cream-300/20 bg-navy-800 text-cream-300/80'}`}>
              {choice}
            </button>)}
          </div>
        </Card>)}
        <Card>
          <label htmlFor="taste-rating" className="mb-2 block text-sm text-cream-100">Mijn score (1–10)</label>
          <input id="taste-rating" type="number" min="1" max="10" step="1" value={rating} onChange={e => setRating(e.target.value)} className="w-full rounded-lg bg-navy-800 p-3 text-cream-100" />
          <label htmlFor="taste-extra" className="mb-2 mt-3 block text-sm text-cream-100">Extra opmerkingen (optioneel)</label>
          <textarea id="taste-extra" value={extra} onChange={e => setExtra(e.target.value)} rows={3} className="w-full rounded-lg bg-navy-800 p-3 text-cream-100" />
        </Card>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-gold-500 p-3 font-semibold text-navy-950 disabled:opacity-40">{busy ? 'Bewaren…' : 'Proefnotitie bewaren'}</button>
        <Link href={`/kelder/wijn/${wine.id}`} className="block text-center text-xs text-cream-300/60">Annuleren</Link>
      </form>}
    </div>
  </>;
}
