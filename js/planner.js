// planner.js - the journey planner. Follow docs/planner-rules.md exactly.
import { toMinutes, fromMinutes } from './time.js';
import { activeServices, isCancelled, isJettyClosed } from './calendar.js';

/**
 * Find the best journey.
 * @param {{network: object, alerts: object, fares: object}} data  the three files in data/
 * @param {{from: string, to: string, date: string, time: string}} query
 * @returns {object} see "Result format" in docs/planner-rules.md
 *
 * Keep this function pure: no DOM, no fetch, no Date.now(), and do not change `data`.
 * The tests call it directly, in the browser and in Node.
 */

export function planJourney(data, query) {
  const { network, alerts, fares } = data;
  const { from, to, date, time } = query;

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time || '');
  let validDate = false;

  if (dateMatch) {
    const [, y, m, d] = dateMatch;
    const parsed = new Date(Date.UTC(+y, +m - 1, +d));
    validDate =
      parsed.getUTCFullYear() === +y &&
      parsed.getUTCMonth() === +m - 1 &&
      parsed.getUTCDate() === +d;
  }

  if (!validDate || !validTime) {
    return { found: false, reason: 'bad-query' };
  }

  const jettyByCode = new Map(network.jetties.map(j => [j.code, j]));

  if (!jettyByCode.has(from) || !jettyByCode.has(to)) {
    return { found: false, reason: 'unknown-jetty' };
  }

  if (from === to) {
    return { found: false, reason: 'same-jetty' };
  }

  if (date < network.valid_from || date > network.valid_to) {
    return { found: false, reason: 'outside-timetable' };
  }

  if (isJettyClosed(alerts, from, date) ||
      isJettyClosed(alerts, to, date)) {
    return { found: false, reason: 'jetty-closed' };
  }

  const services = activeServices(network, date);
  const trips = network.trips.filter(
    trip => services.has(trip.service) &&
      !isCancelled(alerts, trip.id, date)
  );

  const canBoard = trips.some(trip =>
    trip.stops.some(stop =>
      stop.jetty === from && stop.dep !== null
    )
  );

  if (!canBoard) {
    return { found: false, reason: 'no-service' };
  }

  const results = [];
  const queryMinutes = toMinutes(time);

  function explore(currentJetty, earliest, legs, visited) {
    if (legs.length >= 3) return;

    for (const trip of trips) {
      for (let i = 0; i < trip.stops.length - 1; i++) {
        const boarding = trip.stops[i];

        if (boarding.jetty !== currentJetty ||
            boarding.dep === null) continue;

        if (toMinutes(boarding.dep) < earliest) continue;

        for (let j = i + 1; j < trip.stops.length; j++) {
          const alighting = trip.stops[j];

          if (alighting.arr === null) continue;
          if (visited.has(alighting.jetty)) continue;
          if (isJettyClosed(alerts, alighting.jetty, date)) continue;

          const leg = {
            trip: trip.id,
            route: trip.route,
            from: boarding.jetty,
            to: alighting.jetty,
            depart: boarding.dep,
            arrive: alighting.arr
          };

          const nextLegs = [...legs, leg];

          if (alighting.jetty === to) {
            const fare = nextLegs.reduce((sum, item) => {
              const usedTrip = trips.find(t => t.id === item.trip);
              const start = usedTrip.stops.findIndex(
                s => s.jetty === item.from
              );
              const end = usedTrip.stops.findIndex(
                s => s.jetty === item.to
              );

              return sum + legFare(
                fares, item.route, end - start, item.depart
              );
            }, 0);

            results.push({
              found: true,
              depart: nextLegs[0].depart,
              arrive: leg.arrive,
              changes: nextLegs.length - 1,
              fare,
              legs: nextLegs
            });

            continue;
          }

          if (nextLegs.length < 3) {
            const jetty = jettyByCode.get(alighting.jetty);
            const wait = jetty?.min_change_min ?? 5;
            const nextVisited = new Set(visited);
            nextVisited.add(alighting.jetty);

            explore(
              alighting.jetty,
              toMinutes(alighting.arr) + wait,
              nextLegs,
              nextVisited
            );
          }
        }
      }
    }
  }

  explore(from, queryMinutes, [], new Set([from]));

  if (results.length === 0) {
    return { found: false, reason: 'no-more-today' };
  }

  results.sort((a, b) => {
    const arrival = toMinutes(a.arrive) - toMinutes(b.arrive);
    if (arrival !== 0) return arrival;

    if (a.changes !== b.changes) {
      return a.changes - b.changes;
    }

    const departure = toMinutes(b.depart) - toMinutes(a.depart);
    if (departure !== 0) return departure;

    const idsA = a.legs.map(l => l.trip).join('+');
    const idsB = b.legs.map(l => l.trip).join('+');
    return idsA.localeCompare(idsB);
  });

  return results[0];
}


/**
 * Adult fare in rupees for one leg (rule R9).
 * @param {object} fares            data/fares.json
 * @param {string} routeId          "R1" ... "R4"
 * @param {number} stopsTravelled   1 = got off at the next stop
 * @param {string} departHHMM       departure time of this leg, e.g. "22:40" or "24:00"
 */

export function legFare(fares, routeId, stopsTravelled, departHHMM) {
  const route = fares.routes[routeId];

  if (!route) {
    return 0;
  }

  let fare;

  if (route.type === 'flat') {
    fare = route.adult;
  } else if (route.type === 'by_stops') {
    fare = route.adult[stopsTravelled - 1];

    if (fare === undefined) {
      return 0;
    }
  } else {
    return 0;
  }

  const departureMinutes = toMinutes(departHHMM);
  const nightStart = toMinutes(fares.night_surcharge.from);

  if (departureMinutes >= nightStart) {
    fare += fares.night_surcharge.adult;
  }

  return fare;
}

