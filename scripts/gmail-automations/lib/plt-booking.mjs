const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const weekdays = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');

// Only bypass classification for an original, complete PLT table. Other
// senders, replies and unfamiliar layouts still use the normal extractor.
export function parseHannahConfirmation({ from, subject, body }) {
  const sender = (from ?? '').trim().match(/^(?:[^<>]*<)?(hannah\.brittain@debenhamsgroup\.com)>?$/i);
  if (!sender || !/^PLT Booking confirmation$/i.test((subject ?? '').trim())) return null;
  const text = (body ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  const table = text.match(/^Hi,? Please note that the confirmed date is highlighted in orange (.+?) Please ensure to stick to confirmed delivery time slots/i);
  if (!table) return null;

  const groups = new Map();
  for (const row of table[1].split(/ (?=Denovo Sourcing )/i)) {
    const match = row.match(/^Denovo Sourcing .+? \d{1,2}\/\d{1,2}\/\d{4} denovogb@gmail\.com \S+ [YN] \S+ \d+ \d+ [YN] (\d{1,10}) ([A-Z]{3}\d{4}) [YN] \S+ ([A-Z][a-z]{2}) (\d{2})-([A-Z][a-z]{2})-(\d{2}) ((?:[01]\d|2[0-3]):[0-5]\d) ([A-Z]BUK\d+-\d+)$/);
    if (!match) return null;
    const [, rawPO, style, weekday, day, month, year, time, reference] = match;
    const date = new Date(Date.UTC(2000 + Number(year), months.indexOf(month), Number(day)));
    if (!months.includes(month) || date.getUTCDate() !== Number(day) || weekdays[date.getUTCDay()] !== weekday) return null;
    const po = rawPO.padStart(10, '0');
    const confirmed_date = date.toISOString().slice(0, 10);
    const key = [po, confirmed_date, time, reference].join('|');
    if (!groups.has(key)) groups.set(key, { po, styles: [], confirmed_date, confirmed_time: time, reference });
    const { styles } = groups.get(key);
    if (!styles.includes(style)) styles.push(style);
  }
  return { genuine: true, bookings: [...groups.values()] };
}
