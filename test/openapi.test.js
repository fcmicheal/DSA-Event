import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/http/app.js';
import openapi from '../src/http/openapi.js';
import { Router } from '../src/http/router.js';
import { createTicketingServer } from '../src/server.js';
import { createMemoryRepository } from '../src/repositories/memory.js';

function documentedRoutes(spec) {
  return Object.entries(spec.paths).flatMap(([path, pathItem]) =>
    Object.keys(pathItem)
      .filter((method) => ['get', 'post', 'put', 'patch', 'delete'].includes(method))
      .map((method) => ({
        method: method.toUpperCase(),
        path: path.replace(/\{([^}]+)\}/g, ':$1')
      }))
  );
}

test('OpenAPI paths and methods match the registered server routes', () => {
  const router = new Router();
  createApp({ router });

  const normalize = ({ method, path }) => `${method} ${path}`;
  assert.deepEqual(
    router.registeredRoutes.map(normalize).sort(),
    documentedRoutes(openapi).map(normalize).sort()
  );
});

test('API operations document their errors', () => {
  const apiOperations = Object.entries(openapi.paths)
    .filter(([path]) => path.startsWith('/api/'))
    .flatMap(([, pathItem]) => Object.values(pathItem));

  assert.ok(apiOperations.length > 0);
  for (const operation of apiOperations) {
    assert.ok(
      Object.keys(operation.responses).some((status) => Number(status) >= 400),
      `${operation.operationId} should document error responses`
    );
  }
});

test('Hoppscotch files provide ordered requests and ids for the next steps', async () => {
  const collectionUrl = new URL('../docs/hoppscotch/build-4.collection.json', import.meta.url);
  const environmentUrl = new URL('../docs/hoppscotch/local.environment.json', import.meta.url);
  const collection = JSON.parse(await readFile(collectionUrl, 'utf8'));
  const environment = JSON.parse(await readFile(environmentUrl, 'utf8'));
  const requests = collection.folders.flatMap((folder) => folder.requests);
  const scripts = requests.map((request) => request.testScript).join('\n');
  const requestInputs = requests.map((request) =>
    `${request.endpoint}\n${request.body.body}`
  ).join('\n');
  const environmentVariables = new Set(environment.variables.map(({ key }) => key));
  const organizerHeader = requests.some((request) =>
    request.headers.some(({ key, value }) =>
      key.toLowerCase() === 'authorization' && value === 'Bearer <<organizerToken>>'
    )
  );

  assert.deepEqual(collection.folders.map(({ name }) => name), [
    '01 - Create and publish',
    '02 - Book and pay',
    '03 - Cancel unpaid booking',
    '04 - Unpublish event'
  ]);
  for (const id of [
    'eventId',
    'tierId',
    'paymentBookingReference',
    'cancelBookingReference'
  ]) {
    assert.ok(environmentVariables.has(id), `local environment should define ${id}`);
    assert.ok(scripts.includes(`pw.env.set("${id}"`), `a request should save ${id}`);
    assert.ok(requestInputs.includes(`<<${id}>>`), `a later request should use ${id}`);
  }
  assert.ok(environmentVariables.has('organizerToken'));
  assert.ok(environmentVariables.has('userToken'));
  assert.ok(organizerHeader);
});

test('OpenAPI JSON, exported documents, and interactive docs are served', async (context) => {
  const server = createTicketingServer({ repository: createMemoryRepository() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const specResponse = await fetch(`${baseUrl}/openapi.json`);
  assert.equal(specResponse.status, 200);
  assert.match(specResponse.headers.get('content-type'), /application\/json/);
  assert.deepEqual(await specResponse.json(), openapi);

  for (const relativePath of ['../docs/openapi.json', '../public/openapi.json']) {
    const file = fileURLToPath(new URL(relativePath, import.meta.url));
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), openapi);
  }

  const docsResponse = await fetch(`${baseUrl}/docs`);
  assert.equal(docsResponse.status, 200);
  assert.match(docsResponse.headers.get('content-type'), /text\/html/);
  const docsHtml = await docsResponse.text();
  assert.match(docsHtml, /Scalar\.createApiReference/);
  assert.match(docsHtml, /url: '\/openapi\.json'/);
});
