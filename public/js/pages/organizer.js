import {
  addTicketTier,
  createEvent,
  getCurrentUser,
  publishEvent,
  updateEvent,
  updateTicketTier
} from '../api.js';
import {
  clearOrganizerDraft,
  clearSession,
  getOrganizerDraft,
  getToken,
  saveOrganizerDraft
} from '../session.js';

const status = document.querySelector('#organizer-status');
const workspace = document.querySelector('#organizer-workspace');
const eventForm = document.querySelector('#event-form');
const tierForm = document.querySelector('#tier-form');
const selectedEvent = document.querySelector('#selected-event');
const tierDraftList = document.querySelector('#tier-draft-list');
const publishButton = document.querySelector('#publish-button');
const logoutButton = document.querySelector('#logout-button');
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const timezoneLabel = document.querySelector('#event-timezone');
if (timezoneLabel) timezoneLabel.textContent = `Timezone: ${timeZone}`;
let draft = getOrganizerDraft() ?? { event: null, tiers: [] };
let eventId = draft.event?.id ?? null;
let editingTierId = null;

logoutButton.addEventListener('click', () => {
  clearSession();
  window.location.assign('/login.html');
});

function eventMessage(error) {
  status.textContent = error.message || 'Unable to access the organizer dashboard.';
  status.className = 'form-error';
  if (error.status === 401) clearSession();
}

function setEvent(event) {
  eventId = event.id;
  draft.event = event;
  saveOrganizerDraft(draft);
  eventForm.elements.title.value = event.title;
  eventForm.elements.city.value = event.city;
  eventForm.elements.venue.value = event.venue;
  eventForm.elements.startsAt.value = toDateTimeLocal(event.startsAt);
  eventForm.querySelector('button[type="submit"]').textContent = 'Save draft event';
  renderDraft();
  tierForm.hidden = false;
  publishButton.disabled = false;
}

function toDateTimeLocal(value) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function renderDraft() {
  if (!draft.event) {
    selectedEvent.textContent = 'Create an event to add ticket tiers.';
    tierDraftList.replaceChildren();
    return;
  }

  selectedEvent.textContent =
    `Draft event: ${draft.event.title} (${draft.event.id})`;
  tierDraftList.replaceChildren();
  for (const tier of draft.tiers) {
    const card = document.createElement('article');
    card.className = 'draft-tier';
    const title = document.createElement('strong');
    title.textContent = tier.name;
    const details = document.createElement('span');
    details.textContent =
      `ID: ${tier.id} · ₦${tier.priceCents / 100} · ${tier.capacity} seats`;
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'button button-outline';
    edit.textContent = 'Edit tier';
    edit.addEventListener('click', () => {
      editingTierId = tier.id;
      tierForm.elements.name.value = tier.name;
      tierForm.elements.price.value = String(tier.priceCents / 100);
      tierForm.elements.capacity.value = String(tier.capacity);
      tierForm.querySelector('button[type="submit"]').textContent = 'Save tier draft';
      tierForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    card.append(title, details, edit);
    tierDraftList.append(card);
  }
}

eventForm.addEventListener('submit', async (submitEvent) => {
  submitEvent.preventDefault();
  const button = eventForm.querySelector('button[type="submit"]');
  const error = eventForm.querySelector('[role="alert"]');
  const details = Object.fromEntries(new FormData(eventForm).entries());
  const isUpdate = Boolean(eventId);
  button.disabled = true;
  error.textContent = '';
  status.textContent = isUpdate ? 'Saving event draft…' : 'Creating event…';
  try {
    details.startsAt = new Date(details.startsAt).toISOString();
    const event = isUpdate
      ? await updateEvent(eventId, details)
      : await createEvent(details);
    setEvent(event);
    status.textContent = isUpdate
      ? 'Event draft saved. It remains editable until published.'
      : 'Event created. Add at least one ticket tier to publish it.';
  } catch (requestError) {
    error.textContent = requestError.message;
  } finally {
    button.disabled = false;
  }
});

tierForm.addEventListener('submit', async (submitEvent) => {
  submitEvent.preventDefault();
  const button = tierForm.querySelector('button[type="submit"]');
  const error = tierForm.querySelector('[role="alert"]');
  const values = Object.fromEntries(new FormData(tierForm).entries());
  button.disabled = true;
  error.textContent = '';
  status.textContent = 'Adding ticket tier…';
  try {
    const tierDetails = {
      name: values.name,
      priceCents: Number(values.price) * 100,
      capacity: Number(values.capacity)
    };
    const tier = editingTierId
      ? await updateTicketTier(eventId, editingTierId, tierDetails)
      : await addTicketTier(eventId, tierDetails);
    if (editingTierId) {
      draft.tiers = draft.tiers.map((item) => item.id === tier.id ? tier : item);
    } else {
      draft.tiers.push(tier);
    }
    saveOrganizerDraft(draft);
    editingTierId = null;
    renderDraft();
    status.textContent = 'Ticket tier draft saved. It remains editable until published.';
    tierForm.reset();
    tierForm.querySelector('button[type="submit"]').textContent = 'Add ticket tier';
  } catch (requestError) {
    error.textContent = requestError.message;
  } finally {
    button.disabled = false;
  }
});

publishButton.addEventListener('click', async () => {
  publishButton.disabled = true;
  status.textContent = 'Publishing event…';
  try {
    const event = await publishEvent(eventId);
    clearOrganizerDraft();
    draft = { event: null, tiers: [] };
    eventId = null;
    editingTierId = null;
    eventForm.reset();
    eventForm.querySelector('button[type="submit"]').textContent = 'Create draft event';
    tierForm.reset();
    tierForm.hidden = true;
    renderDraft();
    publishButton.disabled = true;
    status.textContent = `${event.title} is now published.`;
  } catch (error) {
    status.textContent = error.message || 'Unable to publish this event.';
    publishButton.disabled = false;
  }
});

if (!getToken()) {
  eventMessage(new Error('Log in with an organizer account to create events.'));
} else {
  try {
    const user = await getCurrentUser();
    if (user.role !== 'organizer') {
      throw new Error('This page is available to organizer accounts only.');
    }
    logoutButton.hidden = false;
    workspace.hidden = false;
    status.textContent = `Signed in as ${user.email}.`;
    renderDraft();
    if (draft.event) setEvent(draft.event);
  } catch (error) {
    eventMessage(error);
  }
}
