const TOKEN_KEY = 'gather.session.token';
const EVENT_KEY = 'gather.organizer.event';
const DRAFT_KEY = 'gather.organizer.draft';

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
  window.sessionStorage.removeItem(DRAFT_KEY);
}

export function saveOrganizerEventId(eventId) {
  if (typeof window === 'undefined') throw new Error('Session storage is unavailable.');
  window.sessionStorage.setItem(EVENT_KEY, eventId);
}

export function getOrganizerEventId() {
  return typeof window === 'undefined' ? null : window.sessionStorage.getItem(EVENT_KEY);
}

export function saveOrganizerDraft(draft) {
  if (typeof window === 'undefined') throw new Error('Session storage is unavailable.');
  window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  if (draft?.event?.id) saveOrganizerEventId(draft.event.id);
}

export function getOrganizerDraft() {
  if (typeof window === 'undefined') return null;
  const value = window.sessionStorage.getItem(DRAFT_KEY);
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    window.sessionStorage.removeItem(DRAFT_KEY);
    return null;
  }
}

export function clearOrganizerDraft() {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(DRAFT_KEY);
  window.sessionStorage.removeItem(EVENT_KEY);
}
