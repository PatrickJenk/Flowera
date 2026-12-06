/** Kalenderrechnung mit Datumswerten YYYY-MM-DD (ohne Zeitzonenverschiebung). */
const zurich = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });

export function todayInZurich(): string {
  return zurich.format(new Date());
}

export function addDays(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Montag der Woche (ISO Woche, Wochenbeginn Montag wie in der Schweiz üblich). */
export function mondayOf(value: string): string {
  const weekday = (new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(value, -weekday);
}

export function isIsoDate(value: string | undefined): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}
