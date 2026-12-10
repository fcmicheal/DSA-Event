import { getToken, saveToken } from './session.js';

async function request(path, { method = 'GET', body } = {}) {
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const details = result?.error ?? {};
    const error = new Error(details.message ?? `Request failed with status ${response.status}.`);
    error.code = details.code ?? 'HTTP_ERROR';
    error.error = details;
    error.status = response.status;
    throw error;
  }
  return result;
}

export async function signup(input) {
  return request('/api/auth/signup', { method: 'POST', body: input });
}

export async function login(input) {
  const session = await request('/api/auth/login', { method: 'POST', body: input });
  saveToken(session.token);
  return session;
}

export function getCurrentUser() {
  return request('/api/auth/me');
}

export function listEvents(criteria = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(criteria)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }
  const suffix = query.size ? `?${query}` : '';
  return request(`/api/events${suffix}`);
}

export function getEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}`);
}

export function createBooking(input) {
  return request('/api/bookings', { method: 'POST', body: input });
}

export function pay(reference, input) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: input
  });
}

export function listBookings() {
  return request('/api/bookings');
}

export function cancelBooking(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
    method: 'POST'
  });
}

export function createEvent(input) {
  return request('/api/events', { method: 'POST', body: input });
}

export function updateEvent(eventId, input) {
  return request(`/api/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: input
  });
}

export function addTicketTier(eventId, input) {
  return request(`/api/events/${encodeURIComponent(eventId)}/tiers`, {
    method: 'POST',
    body: input
  });
}

export function updateTicketTier(eventId, tierId, input) {
  return request(`/api/events/${encodeURIComponent(eventId)}/tiers/${encodeURIComponent(tierId)}`, {
    method: 'PATCH',
    body: input
  });
}

export function publishEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}/publish`, {
    method: 'POST'
  });
}
