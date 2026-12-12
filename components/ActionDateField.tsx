'use client';
import { todayInBelgium } from '@/lib/action-date';
export default function ActionDateField({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return <label className="block text-xs text-cream-300/70">Actiedatum
    <input required type="date" min="1800-01-01" max={todayInBelgium()} value={value} onChange={e => onChange(e.target.value)}
      className="mt-1 block w-full min-w-0 rounded-xl border border-gold-500/20 bg-navy-800 p-3 text-base text-cream-100" />
  </label>;
}
