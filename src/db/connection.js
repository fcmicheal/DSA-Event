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
  const userColumns = new Set(
    database.prepare('PRAGMA table_info(users)').all().map(({ name }) => name)
  );
  if (!userColumns.has('password_hash')) {
    database.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  }
  if (!userColumns.has('role')) {
    database.exec(
      "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer', 'staff'))"
    );
  }
  return database;
}
