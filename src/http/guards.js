import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export async function requireUser({ request, repository }) {
  const authorization = request.headers.authorization;
  const match = typeof authorization === 'string'
    ? /^Bearer ([^\s]+)$/i.exec(authorization)
    : null;
  if (!match) {
    throw new DomainError('UNAUTHENTICATED', 'A bearer token is required.');
  }

  const claims = verifyToken(match[1]);
  const user = await repository.getUserById(claims.sub);
  if (!user) throw new DomainError('UNAUTHENTICATED', 'A valid bearer token is required.');
  return { id: user.id, email: user.email, role: user.role };
}

export function requireRole(user, ...roles) {
  if (!user || !roles.includes(user.role)) {
    throw new DomainError('FORBIDDEN', 'Your account does not have permission to do this.');
  }
  return user;
}
