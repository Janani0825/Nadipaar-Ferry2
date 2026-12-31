// main.js - wires the page to the planner. Half done: finish it using docs/ui-requirements.md.
import { planJourney } from './planner.js';
import { readQuery, toSearch } from './url-state.js';

const form = document.querySelector('#search');
const results = document.querySelector('#results');
let data = null;

async function loadData() {
  const names = ['network', 'alerts', 'fares'];
  const [network, alerts, fares] = await Promise.all(
    names.map((name) => fetch(`data/${name}.json`).then((response) => response.json()))
  );
  return { network, alerts, fares };
}

function fillJetties(network) {
  for (const select of [form.elements.from, form.elements.to]) {
    for (const jetty of network.jetties) {
      const option = document.createElement('option');
      option.value = jetty.code;
      option.textContent = jetty.name;
      select.append(option);
    }
  }
}

function currentQuery() {
  const f = form.elements;
  return { from: f.from.value, to: f.to.value, date: f.date.value, time: f.time.value };
}

function render(result) {
  // TEMPORARY: shows the raw result so you can see the planner working.
  // Replace it with the real view described in U3 to U6.
  results.innerHTML = '<pre>' + JSON.stringify(result, null, 2) + '</pre>';
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  render(planJourney(data, currentQuery()));
  // TODO U2: put the search in the address bar with history.pushState
});

// TODO U2: Back and Forward buttons (popstate)
// TODO U1: Swap button
// TODO U8: Copy link button

loadData().then((loaded) => {
  data = loaded;
  fillJetties(loaded.network);
  // TODO U2: if the page was opened with ?from=...&to=...&date=...&time=..., fill the form and search
});
// TODO U9: what happens if a data file is missing or broken? Right now: nothing at all.
