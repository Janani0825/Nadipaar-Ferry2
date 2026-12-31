
import { planJourney } from './planner.js';
import { readQuery, toSearch } from './url-state.js';
import { displayTime, toMinutes } from './time.js';

const form = document.querySelector('#search');
const results = document.querySelector('#results');
const swapButton = document.querySelector('#swap');

let data = null;
let jettyNames = new Map();
let routeNames = new Map();

results.setAttribute('aria-live', 'polite');

const copyButton = document.createElement('button');
copyButton.type = 'button';
copyButton.className = 'secondary';
copyButton.textContent = 'Copy link';
form.append(copyButton);

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

async function loadData() {
  const names = ['network', 'alerts', 'fares'];

  const loaded = await Promise.all(
    names.map(async (name) => {
      const response = await fetch(`data/${name}.json`);

      if (!response.ok) {
        throw new Error(`Could not load ${name}.json`);
      }

      return response.json();
    })
  );

  const [network, alerts, fares] = loaded;

  if (
    !Array.isArray(network.jetties) ||
    !Array.isArray(network.routes) ||
    !Array.isArray(network.trips) ||
    !alerts ||
    !fares
  ) {
    throw new Error('Timetable data is incomplete');
  }

  return { network, alerts, fares };
}

function fillJetties(network) {
  jettyNames = new Map(
    network.jetties.map((jetty) => [jetty.code, jetty.name])
  );

  routeNames = new Map(
    network.routes.map((route) => [route.id, route.name])
  );

  for (const select of [form.elements.from, form.elements.to]) {
    select.replaceChildren(new Option('Choose a jetty', ''));

    for (const jetty of network.jetties) {
      select.add(new Option(jetty.name, jetty.code));
    }
  }
}

function currentQuery() {
  const fields = form.elements;

  return {
    from: fields.from.value,
    to: fields.to.value,
    date: fields.date.value,
    time: fields.time.value
  };
}

function fillForm(query) {
  form.elements.from.value = query.from;
  form.elements.to.value = query.to;
  form.elements.date.value = query.date;
  form.elements.time.value = query.time;
}

function focusResults() {
  const heading = results.querySelector('#results-heading');

  if (heading) {
    heading.focus();
  }
}

function renderMessage(message) {
  results.innerHTML = `
    <h2 id="results-heading" tabindex="-1">Journey result</h2>
    <p>${escapeHTML(message)}</p>
  `;

  focusResults();
}

function renderLoadError() {
  results.innerHTML = `
    <h2 id="results-heading" tabindex="-1">Timetable unavailable</h2>
    <p>The timetable could not be loaded. Please try again.</p>
    <button type="button" id="try-again">Try again</button>
  `;

  results.querySelector('#try-again').addEventListener('click', start);
  focusResults();
}

function renderJourney(result, query) {
  if (!result.found) {
    const messages = {
      'bad-query': 'Please choose a date and a time.',
      'unknown-jetty': 'Please choose both jetties from the list.',
      'same-jetty': 'From and To are the same jetty.',
      'outside-timetable':
        'This timetable covers 1 January to 31 March 2027 only.',
      'jetty-closed':
        'One of these jetties is closed on this date. See the alerts at the jetty.',
      'no-service':
        `No boats leave ${jettyNames.get(query.from) || query.from} on this date.`,
      'no-more-today':
        `No more boats after ${displayTime(query.time || '00:00')} on this date. Try an earlier time or the next day.`
    };

    renderMessage(
      messages[result.reason] || 'No journey could be found. Please check your search.'
    );
    return;
  }

  const changeLabel = result.changes === 0
    ? 'no change'
    : `${result.changes} ${result.changes === 1 ? 'change' : 'changes'}`;

  const legsHTML = result.legs.map((leg, index) => {
    const previousLeg = result.legs[index - 1];

    let changeHTML = '';

    if (previousLeg) {
      const wait = toMinutes(leg.depart) - toMinutes(previousLeg.arrive);

      changeHTML = `
        <p class="journey-change">
          Change at ${escapeHTML(jettyNames.get(leg.from) || leg.from)}:
          wait ${wait} min
        </p>
      `;
    }

    return `
      ${changeHTML}
      <li class="journey-leg">
        <p>
          <time datetime="${escapeHTML(leg.depart)}">${escapeHTML(displayTime(leg.depart))}</time>
          — Depart from
          <strong>${escapeHTML(jettyNames.get(leg.from) || leg.from)}</strong>
        </p>
        <p>
          <time datetime="${escapeHTML(leg.arrive)}">${escapeHTML(displayTime(leg.arrive))}</time>
          — Arrive at
          <strong>${escapeHTML(jettyNames.get(leg.to) || leg.to)}</strong>
        </p>
        <p>Route: ${escapeHTML(routeNames.get(leg.route) || leg.route)}</p>
      </li>
    `;
  }).join('');

  results.innerHTML = `
    <h2 id="results-heading" tabindex="-1">Your ferry journey</h2>
    <p class="journey-summary">
      Depart <time datetime="${escapeHTML(result.depart)}">${escapeHTML(displayTime(result.depart))}</time>
      · Arrive <time datetime="${escapeHTML(result.arrive)}">${escapeHTML(displayTime(result.arrive))}</time>
      · ${escapeHTML(changeLabel)}
      · ₹${escapeHTML(result.fare)}
    </p>
    <ol class="journey-legs">${legsHTML}</ol>
  `;

  focusResults();
}

function search(query, updateAddress = false) {
  if (updateAddress) {
    history.pushState(null, '', toSearch(query));
  }

  fillForm(query);
  renderJourney(planJourney(data, query), query);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();

  if (!data) {
    renderLoadError();
    return;
  }

  search(currentQuery(), true);
});

swapButton.addEventListener('click', () => {
  const from = form.elements.from.value;
  form.elements.from.value = form.elements.to.value;
  form.elements.to.value = from;
});

window.addEventListener('popstate', () => {
  if (!data) return;

  const query = readQuery(window.location.search);

  if (query) {
    search(query);
  } else {
    form.reset();
    results.replaceChildren();
  }
});

copyButton.addEventListener('click', async () => {
  const link = window.location.href;

  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error('Clipboard unavailable');
    }

    await navigator.clipboard.writeText(link);

    let status = results.querySelector('#copy-status');

    if (!status) {
      status = document.createElement('p');
      status.id = 'copy-status';
      results.append(status);
    }

    status.textContent = 'Link copied';
  } catch {
    let fallback = results.querySelector('#copy-fallback');

    if (!fallback) {
      fallback = document.createElement('div');
      fallback.id = 'copy-fallback';
      results.append(fallback);
    }

    fallback.innerHTML = `
      <p>Copy this link:</p>
      <input aria-label="Journey link" readonly>
    `;

    fallback.querySelector('input').value = link;
    fallback.querySelector('input').focus();
    fallback.querySelector('input').select();
  }
});

async function start() {
  results.replaceChildren();

  try {
    data = await loadData();
    fillJetties(data.network);

    const query = readQuery(window.location.search);

    if (query) {
      search(query);
    }
  } catch {
    data = null;
    renderLoadError();
  }
}

start();
