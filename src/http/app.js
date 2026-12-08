import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DomainError } from '../domain/errors.js';
import { createMemoryRepository } from '../repositories/memory.js';
import { createBookingService } from '../services/bookingService.js';
import { createEventService } from '../services/eventService.js';
import { createAuthService } from '../services/authService.js';
import { mockPaymentGateway } from '../lib/mockPaymentGateway.js';
import openapi from './openapi.js';
import { Router } from './router.js';
import { registerApiRoutes } from './routes.js';
import { registerAuthRoutes } from '../routes/auth.js';

const DEFAULT_PUBLIC_DIRECTORY = fileURLToPath(new URL('../../public/', import.meta.url));
const MAX_JSON_BODY_BYTES = 1_048_576;
const DOMAIN_ERROR_STATUS_CODES = new Map([
  ['VALIDATION', 400],
  ['INVALID_CREDENTIALS', 401],
  ['UNAUTHENTICATED', 401],
  ['NOT_FOUND', 404],
  ['FORBIDDEN', 403],
  ['EMAIL_TAKEN', 409],
  ['PAYMENT_DECLINED', 402],
  ['CONFLICT', 409],
  ['INVALID_STATE', 409],
  ['INVALID_TRANSITION', 409],
  ['SOLD_OUT', 409],
  ['NOT_SOLD_OUT', 409]
]);
const CONTENT_TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8']
]);

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function sendError(response, statusCode, code, message) {
  sendJson(response, statusCode, { error: { code, message } });
}

function errorResponse(error) {
  if (error.statusCode && error.code) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message
    };
  }
  if (error instanceof DomainError) {
    const statusCode = DOMAIN_ERROR_STATUS_CODES.get(error.code) ?? 400;
    return { statusCode, code: error.code, message: error.message };
  }
  return {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred.'
  };
}

async function readJsonBody(request) {
  if (!request.headers['content-type']?.toLowerCase().includes('application/json')) {
    return undefined;
  }

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > MAX_JSON_BODY_BYTES) {
      const error = new Error('Request body is too large.');
      error.statusCode = 413;
      error.code = 'PAYLOAD_TOO_LARGE';
      throw error;
    }
    chunks.push(chunk);
  }

  const text = Buffer.concat(chunks).toString('utf8');
  if (text.length === 0) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error('Request body must contain valid JSON.');
    error.statusCode = 400;
    error.code = 'INVALID_JSON';
    throw error;
  }
}

function isWithinDirectory(directory, candidate) {
  const relativePath = path.relative(directory, candidate);
  return relativePath !== '..' &&
    !relativePath.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativePath);
}

async function serveStaticFile(request, response, pathname, publicDirectory) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendError(response, 400, 'BAD_REQUEST', 'The request path is invalid.');
    return;
  }

  const publicRoot = path.resolve(publicDirectory);
  const requestedPath = path.resolve(publicRoot, `.${decodedPath}`);
  if (!isWithinDirectory(publicRoot, requestedPath)) {
    sendError(response, 404, 'NOT_FOUND', 'Not found.');
    return;
  }

  try {
    const [realRoot, realRequestedPath] = await Promise.all([
      realpath(publicRoot),
      realpath(requestedPath)
    ]);
    if (!isWithinDirectory(realRoot, realRequestedPath)) {
      sendError(response, 404, 'NOT_FOUND', 'Not found.');
      return;
    }

    const requestedInfo = await stat(realRequestedPath);
    const realFile = requestedInfo.isDirectory()
      ? await realpath(path.join(realRequestedPath, 'index.html'))
      : realRequestedPath;
    if (!isWithinDirectory(realRoot, realFile)) {
      sendError(response, 404, 'NOT_FOUND', 'Not found.');
      return;
    }

    const file = await readFile(realFile);
    response.writeHead(200, {
      'content-type': CONTENT_TYPES.get(path.extname(realFile).toLowerCase()) ?? 'application/octet-stream'
    });
    response.end(request.method === 'HEAD' ? undefined : file);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EISDIR') {
      sendError(response, 404, 'NOT_FOUND', 'Not found.');
      return;
    }
    throw error;
  }
}

export function createApp({
  router = new Router(),
  publicDirectory = DEFAULT_PUBLIC_DIRECTORY,
  repository = createMemoryRepository(),
  paymentGateway = mockPaymentGateway
} = {}) {
  registerApiRoutes(router, {
    eventService: createEventService(repository),
    bookingService: createBookingService(repository, paymentGateway),
    repository
  });
  registerAuthRoutes(router, {
    authService: createAuthService(repository),
    repository
  });
  router.add('GET', '/openapi.json', () => openapi);
  router.add('GET', '/health', () => ({ status: 'ok' }));

  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const body = await readJsonBody(request);
      const route = router.match(request.method, url.pathname);

      if (route) {
        const result = await route.handler({
          request,
          params: route.params,
          body
        });
        if (!response.writableEnded) sendJson(response, route.statusCode, result ?? null);
        return;
      }

      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        sendError(response, 404, 'NOT_FOUND', 'Not found.');
        return;
      }

      if (request.method === 'GET' || request.method === 'HEAD') {
        const staticPathname = url.pathname === '/docs' ? '/docs.html' : url.pathname;
        await serveStaticFile(request, response, staticPathname, publicDirectory);
        return;
      }

      sendError(response, 404, 'NOT_FOUND', 'Not found.');
    } catch (error) {
      const result = errorResponse(error);
      sendError(response, result.statusCode, result.code, result.message);
    }
  });
}
