export function registerAuthRoutes(router, { authService }) {
  router.post('/api/auth/signup', async (request, _response, { readBody }) => ({
    status: 201,
    body: await authService.signup(await readBody()),
  }));
  router.post('/api/auth/login', async (request, _response, { readBody }) => ({
    status: 200,
    body: await authService.login(await readBody()),
  }));
  router.get('/api/auth/me', async (request) => ({
    status: 200,
    body: await authService.me(
      request.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '',
    ),
  }));
}
