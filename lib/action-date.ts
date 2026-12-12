/** Calendar dates in the cellar's Belgian timezone; registration timestamps stay immutable. */
export function todayInBelgium(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function validCalendarDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T12:00:00Z')) && Number(value.slice(0, 4)) >= 1800 &&
    new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value;
}
export function actionDate(value = todayInBelgium()): string {
  if (!validCalendarDate(value) || value > todayInBelgium()) throw new Error('Kies een geldige actiedatum, uiterlijk vandaag.');
  return value;
}
export function displayActionDate(value: string): string {
  return value.split('-').reverse().map(v => String(Number(v))).join('/');
}
