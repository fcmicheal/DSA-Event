import { requireUser } from '../http/guards.js';

export function registerAuthRoutes(router, { authService, repository }) {
  router.add('POST', '/api/auth/signup', ({ body }) => authService.signup(body), {
    statusCode: 201
  });
  router.add('POST', '/api/auth/login', ({ body }) => authService.login(body));
  router.add('GET', '/api/auth/me', async ({ request }) => {
    return authService.getCurrentUser(await requireUser({ request, repository }));
  });
  return router;
}
