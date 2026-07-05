// Format a date value as M/D/YYYY (e.g. 6/30/2026).
// Accepts 'YYYY-MM-DD' or ISO timestamps. Parses the parts manually so a plain
// date string is never shifted by a day due to UTC-vs-local timezone conversion.
export function formatDate(value) {
  if (!value) return "—";
  const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(value);
  return `${m}/${d}/${y}`;
}
