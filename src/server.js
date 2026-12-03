import { createApp } from './http/app.js';
import { port } from './config.js';

const server = createApp();

server.listen(port, () => {
  console.log(`Event ticketing server listening on port ${port}.`);
});
