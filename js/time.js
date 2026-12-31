// time.js - helpers for "HH:MM" times on a service day.
// Times can go past midnight: "24:20" means 00:20 the next morning
// (see "time_format" in data/network.json). Never wrap them back to 00:20.

/** "07:05" -> 425, "24:10" -> 1450 */
export function toMinutes(hhmm) {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

/** 425 -> "07:05", 1450 -> "24:10" (keep hours past 24) */
export function fromMinutes(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** For people: "07:05" -> "07:05", "24:10" -> "00:10 (next day)" */
export function displayTime(hhmm) {
  const total = toMinutes(hhmm);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;

  if (hours < 24) {
    return fromMinutes(total);
  }

  const nextDayHours = hours % 24;
  return `${String(nextDayHours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} (next day)`;
}
