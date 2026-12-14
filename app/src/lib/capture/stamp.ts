const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-01-14" -> "14 Jan 2027". Parsed as a calendar date, never shifted by time zone. */
export function formatStampDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** The witness line: "salar fuit hic, 14 Jan 2027, The Met Fifth Avenue". */
export function formatStamp(username: string, isoDate: string, place: string): string {
  return `${username} fuit hic, ${formatStampDate(isoDate)}, ${place}`;
}
