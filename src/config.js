const configuredPort = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(configuredPort) || configuredPort < 0 || configuredPort > 65535) {
  throw new RangeError('PORT must be a whole number between 0 and 65535.');
}

export const port = configuredPort;
