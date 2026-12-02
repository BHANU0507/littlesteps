/** "2026-27" style academic year (starts in June). */
export const thisYear = () => {
  const d = new Date();
  const y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
};

/** "3 yrs 4 mo" from a YYYY-MM-DD birth date. */
export const ageOf = (dob: string | null) => {
  if (!dob) return '';
  const b = new Date(dob + 'T12:00:00'), n = new Date();
  let m = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth();
  if (n.getDate() < b.getDate()) m--;
  return m < 0 ? '' : m < 24 ? `${m} mo` : `${Math.floor(m / 12)} yrs${m % 12 ? ` ${m % 12} mo` : ''}`;
};
