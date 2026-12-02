/**
 * Dates follow the *school's* time zone, not the phone's, so a parent travelling abroad
 * or a school in another zone still sees the same "today" as the database (school_today()).
 */
let schoolTimeZone: string | undefined;

export function setSchoolTimeZone(tz: string | undefined) {
  schoolTimeZone = tz;
}

function ymdIn(tz: string | undefined, d: Date): [number, number, number] {
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
      const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
      const y = get('year'), m = get('month'), day = get('day');
      if (y && m && day) return [y, m, day];
    } catch {
      // unknown zone or no Intl time zone support: fall back to the phone's clock
    }
  }
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()];
}

/** The school's local date as YYYY-MM-DD, optionally shifted by whole days. */
export function today(offsetDays = 0, now = new Date()): string {
  const [y, m, d] = ymdIn(schoolTimeZone, now);
  const shifted = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return shifted.toISOString().slice(0, 10);
}

export function timeOf(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...(schoolTimeZone ? { timeZone: schoolTimeZone } : {}) });
}

/** Works for both YYYY-MM-DD dates and full timestamps. */
export function niceDate(iso: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  return new Date(dateOnly ? `${iso}T12:00:00Z` : iso).toLocaleDateString([], {
    weekday: 'short', month: 'short', day: 'numeric', ...(dateOnly ? { timeZone: 'UTC' } : schoolTimeZone ? { timeZone: schoolTimeZone } : {}),
  });
}
