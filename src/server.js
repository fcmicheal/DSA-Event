import { pathToFileURL } from 'node:url';
import { createApp } from './http/app.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';
import { createMemoryRepository } from './repositories/memory.js';
import { port as configuredPort } from './config.js';

export function createTicketingServer({
  repository = createMemoryRepository(),
  paymentGateway = createMockPaymentGateway()
} = {}) {
  return createApp({ repository, paymentGateway });
}

export function startServer(port = configuredPort) {
  const server = createTicketingServer();
  server.listen(port, () => {
    console.log(`Event ticketing server listening on port ${port}`);
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}