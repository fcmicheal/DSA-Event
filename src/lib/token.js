import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const TOKEN_LIFETIME_SECONDS = 60 * 60;

function secret() {
  const configured = process.env.JWT_SECRET;
  if (typeof configured !== 'string' || configured.length === 0) {
    throw new Error('JWT_SECRET must be set to sign and verify tokens.');
  }
  return configured;
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function invalidToken() {
  return new DomainError('UNAUTHENTICATED', 'A valid bearer token is required.');
}

export function signToken(claims, {
  expiresInSeconds = TOKEN_LIFETIME_SECONDS,
  now = () => Math.floor(Date.now() / 1000)
} = {}) {
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new RangeError('Token lifetime must be a positive whole number of seconds.');
  }
  const issuedAt = now();
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    ...claims,
    iat: issuedAt,
    exp: issuedAt + expiresInSeconds
  });
  const unsigned = `${header}.${payload}`;
  const signature = createHmac('sha256', secret()).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

export function verifyToken(token, { now = () => Math.floor(Date.now() / 1000) } = {}) {
  if (typeof token !== 'string') throw invalidToken();
  const parts = token.split('.');
  if (parts.length !== 3) throw invalidToken();

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw invalidToken();
  }
  if (!header || header.alg !== 'HS256') throw invalidToken();

  const expectedSignature = Buffer.from(
    createHmac('sha256', secret()).update(`${parts[0]}.${parts[1]}`).digest('base64url'),
    'base64url'
  );
  let providedSignature;
  try {
    providedSignature = Buffer.from(parts[2], 'base64url');
  } catch {
    throw invalidToken();
  }
  if (providedSignature.length !== expectedSignature.length ||
      !timingSafeEqual(providedSignature, expectedSignature)) {
    throw invalidToken();
  }

  const currentTime = now();
  if (!payload || !Number.isSafeInteger(payload.exp) || payload.exp <= currentTime ||
      !Number.isSafeInteger(payload.iat) || payload.iat > currentTime ||
      typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
    throw invalidToken();
  }
  return payload;
}
