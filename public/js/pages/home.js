import { getCurrentUser, listEvents } from '../api.js';
import { getToken } from '../session.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const filterForm = document.querySelector('#filters');
const eventList = document.querySelector('#event-list');
const resultsCount = document.querySelector('#results-count');
const citySelect = document.querySelector('#city');

async function updateAuthDashboardLink() {
  const link = document.querySelector('#auth-dashboard-link');
  if (!link || !getToken()) return;
  try {
    const user = await getCurrentUser();
    link.textContent = user.role === 'organizer'
      ? 'Organizer Dashboard'
      : 'My Tickets';
    link.href = user.role === 'organizer' ? '/organizer.html' : '/tickets.html';
  } catch {
    link.textContent = 'Log in / Sign up';
    link.href = '/login.html';
  }
}

function populateCities(events) {
  const cities = [...new Set(events.map((event) => event.city))]
    .sort((left, right) => left.localeCompare(right));
  citySelect.replaceChildren(el('option', { value: '' }, 'All cities'));
  cities.forEach((city) => citySelect.append(el('option', { value: city }, city)));
}

function eventCard(event) {
  const lowestPrice = Math.min(...event.tiers.map((tier) => tier.priceCents));
  const availableSeats = event.tiers.reduce((total, tier) => total + tier.seatsLeft, 0);
  return el('article', { className: 'event-card' }, [
    el('div', { className: 'event-card-top' }, [
      el('span', { className: 'event-city' }, event.city),
      el('span', { className: 'availability' }, `${availableSeats} tickets left`)
    ]),
    el('p', { className: 'event-date' }, formatEventDate(event.startsAt)),
    el('h3', {}, event.title),
    el('p', { className: 'event-venue' }, event.venue),
    el('div', { className: 'event-card-bottom' }, [
      el('p', { className: 'starting-price' }, [
        el('span', {}, 'From'),
        el('strong', {}, formatPrice(lowestPrice))
      ]),
      el('a', {
        className: 'button button-outline',
        href: `/event.html?id=${encodeURIComponent(event.id)}`
      }, 'View event')
    ])
  ]);
}

function readCriteria() {
  const formData = new FormData(filterForm);
  const criteria = {
    q: String(formData.get('q') ?? '').trim(),
    city: String(formData.get('city') ?? ''),
    sort: String(formData.get('sort') ?? 'date')
  };
  const maxPrice = String(formData.get('maxPrice') ?? '').trim();
  if (maxPrice !== '') {
    const asNumber = Number(maxPrice);
    if (!Number.isSafeInteger(asNumber) || asNumber < 0) {
      throw new Error('Enter a whole, non-negative maximum price.');
    }
    criteria.maxPriceCents = asNumber * 100;
  }
  return criteria;
}

async function renderEvents(criteria = {}) {
  eventList.replaceChildren(el('p', { className: 'loading-message', role: 'status' }, 'Finding events…'));
  try {
    const { events } = await listEvents(criteria);
    eventList.replaceChildren(...events.map(eventCard));
    resultsCount.textContent = `${events.length} ${events.length === 1 ? 'event' : 'events'}`;
    if (events.length === 0) {
      eventList.append(el('div', { className: 'empty-state' }, [
        el('h3', {}, 'No events found'),
        el('p', {}, 'Try another search or loosen your filters.')
      ]));
    }
  } catch (error) {
    eventList.replaceChildren(el('p', { className: 'form-error', role: 'alert' },
      error.error?.message ?? error.message));
    resultsCount.textContent = '';
  }
}

filterForm.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    void renderEvents(readCriteria());
  } catch (error) {
    eventList.replaceChildren(el('p', { className: 'form-error', role: 'alert' }, error.message));
    resultsCount.textContent = '';
  }
});

const initial = await listEvents();
populateCities(initial.events);
await renderEvents();
await updateAuthDashboardLink();
