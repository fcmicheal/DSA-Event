const TOKEN_KEY = 'gather.session.token';
const EVENT_KEY = 'gather.organizer.event';

export function getToken() {
  return typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new TypeError('A session token is required.');
  }
  if (typeof window === 'undefined') throw new Error('Session storage is unavailable.');
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(EVENT_KEY);
}

export function saveOrganizerEventId(eventId) {
  if (typeof window === 'undefined') throw new Error('Session storage is unavailable.');
  window.sessionStorage.setItem(EVENT_KEY, eventId);
}

export function getOrganizerEventId() {
  return typeof window === 'undefined' ? null : window.sessionStorage.getItem(EVENT_KEY);
}
