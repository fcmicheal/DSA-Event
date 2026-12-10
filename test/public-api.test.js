import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBooking,
  getCurrentUser,
  listEvents,
  login,
  signup
} from '../public/js/api.js';
import {
  clearOrganizerDraft,
  getOrganizerDraft,
  getToken,
  saveOrganizerDraft
} from '../public/js/session.js';

test('browser API fetches the server, stores login tokens, and sends bearer authorization', async () => {
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  const storage = new Map();
  const calls = [];
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    },
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    }
  };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    const body = url === '/api/auth/login'
      ? { user: { id: 'attendee-1', role: 'attendee' }, token: 'signed-token' }
      : { events: [] };
    return { ok: true, status: 200, json: async () => body };
  };

  try {
    const session = await login({ email: 'person@example.test', password: 'secret123' });
    assert.equal(session.user.role, 'attendee');
    assert.equal(getToken(), 'signed-token');
    await getCurrentUser();
    assert.match(calls[1].url, /^\/api\/auth\/me$/);
    assert.equal(calls[1].options.headers.authorization, 'Bearer signed-token');
    assert.equal(calls[0].options.body, JSON.stringify({
      email: 'person@example.test',
      password: 'secret123'
    }));

    await listEvents({ city: 'Lagos', sort: 'date' });
    assert.match(calls[2].url, /city=Lagos/);
    assert.equal(calls[2].options.headers.authorization, 'Bearer signed-token');
  } finally {
    globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
  }
});

test('browser API does not store a session token after signup', async () => {
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  const storage = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    },
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    }
  };
  globalThis.fetch = async () => ({
    ok: true,
    status: 201,
    json: async () => ({
      user: { id: 'attendee-1', role: 'attendee' },
      token: 'signup-token'
    })
  });

  try {
    const result = await signup({ email: 'person@example.test', password: 'secret123' });
    assert.equal(result.token, 'signup-token');
    assert.equal(getToken(), null);
  } finally {
    globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
  }
});

test('browser API reports server errors instead of returning success-shaped fallbacks', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ error: { code: 'UNAUTHENTICATED', message: 'Token expired.' } })
  });
  try {
    await assert.rejects(
      createBooking({ tierId: 'tier-1', quantity: 1 }),
      (error) => error.code === 'UNAUTHENTICATED' && error.message === 'Token expired.'
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('organizer draft event and tiers remain in session storage', () => {
  const previousWindow = globalThis.window;
  const storage = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    },
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key)
    }
  };

  try {
    const draft = {
      event: {
        id: 'event-1',
        title: 'Lagos Tech Meetup',
        city: 'Lagos',
        venue: 'Landmark Centre',
        startsAt: '2027-01-17T17:00:00Z'
      },
      tiers: [{
        id: 'tier-1',
        name: 'General',
        priceCents: 500000,
        capacity: 100
      }]
    };
    saveOrganizerDraft(draft);
    assert.deepEqual(getOrganizerDraft(), draft);
    clearOrganizerDraft();
    assert.equal(getOrganizerDraft(), null);
  } finally {
    globalThis.window = previousWindow;
  }
});
