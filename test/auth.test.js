import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/http/app.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createAuthService } from '../src/services/authService.js';
import { signToken } from '../src/lib/token.js';

process.env.JWT_SECRET = 'auth-integration-tests-only-secret';

async function withServer(run, repository = createMemoryRepository()) {
  const server = createApp({ repository });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

async function request(baseUrl, route, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

async function signup(baseUrl, email, role = 'attendee') {
  return request(baseUrl, '/api/auth/signup', {
    method: 'POST',
    body: { email, password: 'correct-horse', role }
  });
}

test('signup hashes passwords, login returns a token, and credential errors match', async () => {
  const repository = createMemoryRepository();
  await withServer(async (baseUrl) => {
    const signupResponse = await request(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: { email: 'person@example.test', password: 'correct-horse' }
    });
    assert.equal(signupResponse.status, 201);
    assert.equal(signupResponse.body.user.role, 'attendee');
    assert.ok(signupResponse.body.token);
    assert.equal('password' in signupResponse.body, false);
    assert.equal('passwordHash' in signupResponse.body.user, false);
    const stored = await repository.getUserByEmail('person@example.test');
    assert.notEqual(stored.passwordHash, 'correct-horse');

    const duplicate = await request(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: { email: 'PERSON@example.test', password: 'correct-horse' }
    });
    assert.equal(duplicate.body.error.code, 'EMAIL_TAKEN');

    const loggedIn = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'person@example.test', password: 'correct-horse' }
    });
    assert.equal(loggedIn.status, 200);
    assert.ok(loggedIn.body.token);

    const wrongPassword = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'person@example.test', password: 'wrong-password' }
    });
    const unknownEmail = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'missing@example.test', password: 'wrong-password' }
    });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.deepEqual(wrongPassword.body, unknownEmail.body);
    assert.equal(wrongPassword.body.error.code, 'INVALID_CREDENTIALS');

    const shortPassword = await request(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: { email: 'short@example.test', password: 'short' }
    });
    assert.equal(shortPassword.body.error.code, 'VALIDATION');
  }, repository);
});

test('bad and expired bearer tokens are unauthenticated, and wrong roles are forbidden', async () => {
  await withServer(async (baseUrl) => {
    const organizer = await signup(baseUrl, 'organizer@example.test', 'organizer');
    const attendee = await signup(baseUrl, 'attendee@example.test');
    const user = attendee.body.user;
    const currentUser = await request(baseUrl, '/api/auth/me', {
      token: attendee.body.token
    });
    assert.deepEqual(currentUser.body, user);
    const expiredToken = signToken(
      { sub: user.id, role: 'attendee' },
      { expiresInSeconds: 1, now: () => 1 }
    );
    const header = Buffer.from(JSON.stringify({ alg: 'HS512', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      sub: user.id,
      role: 'attendee',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60
    })).toString('base64url');
    const unsigned = `${header}.${payload}`;
    const disallowedAlgorithmToken = `${unsigned}.${createHmac('sha256', process.env.JWT_SECRET)
      .update(unsigned).digest('base64url')}`;

    for (const token of ['not-a-token', expiredToken, disallowedAlgorithmToken]) {
      const result = await request(baseUrl, '/api/auth/me', { token });
      assert.equal(result.status, 401);
      assert.equal(result.body.error.code, 'UNAUTHENTICATED');
    }

    const forbidden = await request(baseUrl, '/api/events', {
      method: 'POST',
      token: attendee.body.token,
      body: {
        title: 'Forbidden event',
        city: 'Lagos',
        venue: 'Test Hall',
        startsAt: '2027-01-01T10:00:00Z'
      }
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, 'FORBIDDEN');
    const wrongBookingRole = await request(baseUrl, '/api/bookings', {
      method: 'POST',
      token: organizer.body.token,
      body: { tierId: 'tier-1', quantity: 1 }
    });
    assert.equal(wrongBookingRole.status, 403);
    assert.equal(wrongBookingRole.body.error.code, 'FORBIDDEN');
    assert.ok(organizer.body.token);
  });
});

test('an attendee cannot read another attendee booking', async () => {
  await withServer(async (baseUrl) => {
    const organizer = await signup(baseUrl, 'host@example.test', 'organizer');
    const attendeeA = await signup(baseUrl, 'first@example.test');
    const attendeeB = await signup(baseUrl, 'second@example.test');
    const event = await request(baseUrl, '/api/events', {
      method: 'POST',
      token: organizer.body.token,
      body: {
        title: 'Privacy test',
        city: 'Lagos',
        venue: 'Test Hall',
        startsAt: '2027-01-01T10:00:00Z'
      }
    });
    const tier = await request(baseUrl, `/api/events/${event.body.id}/tiers`, {
      method: 'POST',
      token: organizer.body.token,
      body: { name: 'General', priceCents: 1000, capacity: 2 }
    });
    await request(baseUrl, `/api/events/${event.body.id}/publish`, {
      method: 'POST',
      token: organizer.body.token
    });
    const booking = await request(baseUrl, '/api/bookings', {
      method: 'POST',
      token: attendeeA.body.token,
      body: { tierId: tier.body.id, quantity: 1 }
    });

    const hiddenBooking = await request(
      baseUrl,
      `/api/bookings/${booking.body.reference}`,
      { token: attendeeB.body.token }
    );
    assert.equal(hiddenBooking.status, 404);
    assert.equal(hiddenBooking.body.error.code, 'NOT_FOUND');
  });
});

test('SQLite upgrades an existing users table and persists password hashes and roles', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'event-auth-'));
  const databasePath = path.join(directory, 'ticketing.db');
  const legacyDatabase = new DatabaseSync(databasePath);
  legacyDatabase.exec(
    'CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE)'
  );
  legacyDatabase.prepare(
    'INSERT INTO users (id, name, email) VALUES (?, ?, ?)'
  ).run('legacy-user', 'Legacy User', 'legacy@example.test');
  legacyDatabase.close();

  try {
    const repository = createSqliteRepository({ databasePath });
    let session;
    try {
      const legacyUser = await repository.getUserById('legacy-user');
      assert.equal(legacyUser.role, 'attendee');
      assert.equal(legacyUser.passwordHash, null);

      session = await createAuthService(repository).signup({
        email: 'sqlite@example.test',
        password: 'secure-password',
        role: 'organizer'
      });
      assert.equal(session.user.role, 'organizer');
    } finally {
      repository.close();
    }

    const reopened = createSqliteRepository({ databasePath });
    try {
      const saved = await reopened.getUserByEmail('sqlite@example.test');
      assert.equal(saved.role, 'organizer');
      assert.notEqual(saved.passwordHash, 'secure-password');
      const loggedIn = await createAuthService(reopened).login({
        email: 'sqlite@example.test',
        password: 'secure-password'
      });
      assert.equal(loggedIn.user.id, session.user.id);
    } finally {
      reopened.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
