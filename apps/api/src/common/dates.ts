/** Kalenderdaten (PostgreSQL DATE) werden als UTC Mitternacht übertragen. */
export function toDbDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function fromDbDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function fromDbDateOrNull(value: Date | null): string | null {
  return value ? fromDbDate(value) : null;
}

const zurich = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Verschiebt ein Kalenderdatum um n Tage. */
export function addDays(value: string, days: number): string {
  const date = toDbDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return fromDbDate(date);
}

/** Heutiges Datum in der Schweiz (YYYY-MM-DD), unabhängig von der Serverzeitzone. */
export function todayInZurich(now = new Date()): string {
  return zurich.format(now);
}
