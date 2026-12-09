import { addTicketTier, createEvent, getCurrentUser, publishEvent } from '../api.js';
import { clearSession, getToken, getOrganizerEventId, saveOrganizerEventId } from '../session.js';

const status = document.querySelector('#organizer-status');
const workspace = document.querySelector('#organizer-workspace');
const eventForm = document.querySelector('#event-form');
const tierForm = document.querySelector('#tier-form');
const selectedEvent = document.querySelector('#selected-event');
const publishButton = document.querySelector('#publish-button');
const logoutButton = document.querySelector('#logout-button');
let eventId = getOrganizerEventId();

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
  saveOrganizerEventId(event.id);
  selectedEvent.textContent = `Draft event: ${event.title} (${event.id})`;
  tierForm.hidden = false;
  publishButton.disabled = false;
}

eventForm.addEventListener('submit', async (submitEvent) => {
  submitEvent.preventDefault();
  const button = eventForm.querySelector('button[type="submit"]');
  const error = eventForm.querySelector('[role="alert"]');
  const details = Object.fromEntries(new FormData(eventForm).entries());
  button.disabled = true;
  error.textContent = '';
  status.textContent = 'Creating event…';
  try {
    details.startsAt = new Date(details.startsAt).toISOString();
    const event = await createEvent(details);
    setEvent(event);
    status.textContent = 'Event created. Add at least one ticket tier to publish it.';
    eventForm.reset();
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
    await addTicketTier(eventId, {
      name: values.name,
      priceCents: Number(values.price) * 100,
      capacity: Number(values.capacity)
    });
    status.textContent = 'Ticket tier added. You can add another or publish this event.';
    tierForm.reset();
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
    if (eventId) {
      selectedEvent.textContent = `Current event: ${eventId}`;
      tierForm.hidden = false;
      publishButton.disabled = false;
    }
  } catch (error) {
    eventMessage(error);
  }
}
