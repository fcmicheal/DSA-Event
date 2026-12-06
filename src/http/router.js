export class Router {
  #routes = [];

  get registeredRoutes() {
    return this.#routes.map(({ method, path }) => ({ method, path }));
  }

  add(method, path, handler) {
    if (typeof method !== 'string' || typeof path !== 'string' || typeof handler !== 'function') {
      throw new TypeError('A route requires a method, path, and handler.');
    }

    const segments = path.split('/').filter(Boolean);
    this.#routes.push({
      method: method.toUpperCase(),
      path,
      segments,
      handler
    });
    return this;
  }

  match(method, pathname) {
    const requestSegments = pathname.split('/').filter(Boolean);

    for (const route of this.#routes) {
      if (route.method !== method.toUpperCase() || route.segments.length !== requestSegments.length) {
        continue;
      }

      const params = {};
      let matches = true;
      for (let index = 0; index < route.segments.length; index += 1) {
        const expected = route.segments[index];
        const actual = requestSegments[index];

        if (expected.startsWith(':')) {
          try {
            params[expected.slice(1)] = decodeURIComponent(actual);
          } catch {
            matches = false;
            break;
          }
        } else if (expected !== actual) {
          matches = false;
          break;
        }
      }

      if (matches) return { handler: route.handler, params };
    }

    return null;
  }
}
