import { DomainError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';
import { requireRecord, requireText } from '../domain/validation.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';

const ALLOWED_ROLES = new Set(['attendee', 'organizer', 'staff']);
const INVALID_CREDENTIALS_MESSAGE = 'Email or password is incorrect.';

function normalizeEmail(value) {
  const email = requireText(value, 'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new DomainError('VALIDATION', 'Email must be a valid email address.');
  }
  return email;
}

function publicUser(user) {
  return { id: user.id, email: user.email, role: user.role };
}

function issueSession(user) {
  const safeUser = publicUser(user);
  return {
    user: safeUser,
    token: signToken({ sub: user.id, role: user.role })
  };
}

export function createAuthService(repository) {
  return {
    async signup(input) {
      requireRecord(input, 'Request body');
      const email = normalizeEmail(input.email);
      if (typeof input.password !== 'string' || input.password.length < 8) {
        throw new DomainError('VALIDATION', 'Password must be at least 8 characters long.');
      }
      const role = input.role ?? 'attendee';
      if (!ALLOWED_ROLES.has(role)) {
        throw new DomainError(
          'VALIDATION',
          `Role must be one of: ${[...ALLOWED_ROLES].join(', ')}.`
        );
      }
      if (await repository.getUserByEmail(email)) {
        throw new DomainError('EMAIL_TAKEN', 'An account with this email already exists.');
      }

      const user = {
        id: newId(),
        name: email,
        email,
        passwordHash: await hashPassword(input.password),
        role
      };
      try {
        await repository.createUser(user);
      } catch (error) {
        if (await repository.getUserByEmail(email)) {
          throw new DomainError('EMAIL_TAKEN', 'An account with this email already exists.');
        }
        throw error;
      }
      return issueSession(user);
    },

    async login(input) {
      requireRecord(input, 'Request body');
      const email = normalizeEmail(input.email);
      if (typeof input.password !== 'string') {
        throw new DomainError('INVALID_CREDENTIALS', INVALID_CREDENTIALS_MESSAGE);
      }
      const user = await repository.getUserByEmail(email);
      if (!user?.passwordHash || !(await verifyPassword(input.password, user.passwordHash))) {
        throw new DomainError('INVALID_CREDENTIALS', INVALID_CREDENTIALS_MESSAGE);
      }
      return issueSession(user);
    },

    getCurrentUser(user) {
      return publicUser(user);
    }
  };
}
