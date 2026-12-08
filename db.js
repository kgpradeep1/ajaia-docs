const { DatabaseSync } = require('node:sqlite'); // built into Node 22.13+, no native build needed

const SEED_USERS = [
  ['Alice Rao', 'alice@ajaia.test'],
  ['Bob Singh', 'bob@ajaia.test'],
  ['Carol Mehta', 'carol@ajaia.test'],
];

function openDb(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS shares (
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('editor','viewer')),
      PRIMARY KEY (document_id, user_id)
    );
  `);
  const insert = db.prepare('INSERT OR IGNORE INTO users (name, email) VALUES (?, ?)');
  SEED_USERS.forEach((u) => insert.run(...u));
  return db;
}

module.exports = { openDb, SEED_USERS };
