import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

export function getDatabasePath() {
  const configured = process.env.DATABASE_PATH;
  return configured
    ? path.resolve(process.cwd(), configured)
    : path.resolve(process.cwd(), 'data', 'ticketing.db');
}

export function openDatabase(databasePath = getDatabasePath()) {
  const resolvedPath = path.resolve(databasePath);
  mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const database = new DatabaseSync(resolvedPath);
  database.exec('PRAGMA foreign_keys = ON');
  database.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  return database;
}
