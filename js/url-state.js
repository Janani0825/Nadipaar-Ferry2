// url-state.js - keep the search in the address bar (rule U2 in docs/ui-requirements.md).
// Both functions are pure, so the tests can call them without a browser.

/**
 * Read from, to, date and time from a search string such as
 * "?from=BHG&to=KTG&date=2027-01-15&time=07:00".
 * Return an object with exactly those four keys (a missing one becomes ""),
 * or null if none of the four is present.
 */
export function readQuery(search) {
  // TODO
  const params = new URLSearchParams(search);

  const keys = ['from', 'to', 'date', 'time'];

  if (!keys.some((key) => params.has(key))) {
    return null;
  }

  return {
    from: params.get('from') || '',
    to: params.get('to') || '',
    date: params.get('date') || '',
    time: params.get('time') || ''
  }
}

/**
 * Build the search string, always in the order from, to, date, time:
 * {from:"BHG", to:"KTG", date:"2027-01-15", time:"07:00"} -> "?from=BHG&to=KTG&date=2027-01-15&time=07:00"
 */

export function toSearch(query) {
  const params = new URLSearchParams();

  params.set('from', query.from || '');
  params.set('to', query.to || '');
  params.set('date', query.date || '');
  params.set('time', query.time || '');

  return `?${params.toString().replace(/%3A/gi, ':')}`;
}


