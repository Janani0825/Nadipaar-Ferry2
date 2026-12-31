// calendar.js - which services and trips run on a date.
// Read rules R3 and R5 in docs/planner-rules.md before you change anything here.


/** Monday = 0, Tuesday = 1 ... Sunday = 6. */
export function weekdayIndex(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (weekday + 6) % 7;
}

/** The ids of the services that run on dateStr, as a Set. */
export function activeServices(network, dateStr) {
  const i = weekdayIndex(dateStr);
  const active = new Set();

  for (const service of network.services) {
    if (service.days[i] === 1) {
      active.add(service.id);
    }
  }

  const exception = (network.service_exceptions || [])
    .find((item) => item.date === dateStr);

  if (exception) {
    for (const serviceId of exception.remove || []) {
      active.delete(serviceId);
    }

    for (const serviceId of exception.add || []) {
      active.add(serviceId);
    }
  }

  return active;
}

/** True if an alert cancels this trip on this date. */
export function isCancelled(alerts, tripId, dateStr) {
  return (alerts.alerts || []).some((alert) =>
    alert.type === 'cancellation' &&
    (alert.trip_ids || []).includes(tripId) &&
    (alert.dates || []).includes(dateStr)
  );
}

/** True if a jetty is closed on this date, including both endpoints. */
export function isJettyClosed(alerts, jettyCode, dateStr) {
  return (alerts.alerts || []).some((alert) =>
    alert.type === 'jetty_closed' &&
    alert.jetty === jettyCode &&
    alert.from <= dateStr &&
    dateStr <= alert.to
  );
}
