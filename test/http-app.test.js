import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { request as httpRequest } from 'node:http';
import { createApp } from '../src/http/app.js';
import { Router } from '../src/http/router.js';

async function withServer(server, run) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, options, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8')
      }));
    });
    req.on('error', reject);
    req.end(options.body);
  });
}

test('a real HTTP GET to /health returns the health JSON', async () => {
  const server = createApp();
  await withServer(server, async (baseUrl) => {
    const response = await request(`${baseUrl}/health`);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { status: 'ok' });
  });
});

test('unknown API paths and malformed JSON use the standard error shape', async () => {
  const server = createApp();
  await withServer(server, async (baseUrl) => {
    const missing = await request(`${baseUrl}/api/not-a-route`);
    assert.equal(missing.statusCode, 404);
    assert.deepEqual(JSON.parse(missing.body), {
      error: { code: 'NOT_FOUND', message: 'Not found.' }
    });

    const malformed = await request(`${baseUrl}/api/not-a-route`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad json'
    });
    assert.equal(malformed.statusCode, 400);
    assert.deepEqual(JSON.parse(malformed.body), {
      error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON.' }
    });
  });
});

test('unexpected handler errors return a generic message without a stack trace', async () => {
  const router = new Router().add('GET', '/api/fails', () => {
    throw new Error('private implementation detail');
  });
  const server = createApp({ router });

  await withServer(server, async (baseUrl) => {
    const response = await request(`${baseUrl}/api/fails`);
    assert.equal(response.statusCode, 500);
    assert.deepEqual(JSON.parse(response.body), {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.'
      }
    });
    assert.equal(response.body.includes('private implementation detail'), false);
    assert.equal(response.body.includes(' at '), false);
  });
});

test('static files are served from public and paths cannot escape it', async () => {
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'event-ticketing-'));
  const publicDirectory = path.join(temporaryDirectory, 'public');
  await mkdir(publicDirectory);
  await writeFile(path.join(publicDirectory, 'hello.txt'), 'hello');
  await writeFile(path.join(temporaryDirectory, 'secret.txt'), 'secret');

  const server = createApp({ publicDirectory });
  try {
    await withServer(server, async (baseUrl) => {
      const file = await request(`${baseUrl}/hello.txt`);
      assert.equal(file.statusCode, 200);
      assert.equal(file.body, 'hello');

      const escaped = await request(`${baseUrl}/..%2fsecret.txt`);
      assert.equal(escaped.statusCode, 404);
      assert.deepEqual(JSON.parse(escaped.body), {
        error: { code: 'NOT_FOUND', message: 'Not found.' }
      });
    });
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});
