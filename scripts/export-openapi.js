import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import openapi from '../src/http/openapi.js';

const serialized = `${JSON.stringify(openapi, null, 2)}\n`;
const outputFiles = [
  new URL('../docs/openapi.json', import.meta.url),
  new URL('../public/openapi.json', import.meta.url)
];

await Promise.all(outputFiles.map((file) =>
  writeFile(fileURLToPath(file), serialized, 'utf8')
));

console.log('Exported OpenAPI document to docs/openapi.json and public/openapi.json.');
