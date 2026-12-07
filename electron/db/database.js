// Base de données SQLite locale (module intégré à Node : aucune dépendance native).
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA, SCHEMA_VERSION } from './schema.js';

export function openDatabase(filePath) {
  const db = new DatabaseSync(filePath);
  db.exec('PRAGMA foreign_keys = ON');
  if (filePath !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  migrate(db);
  return db;
}

function migrate(db) {
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > SCHEMA_VERSION) {
    throw new Error('Cette base de données vient d’une version plus récente de l’application.');
  }
  if (version < 1) {
    transaction(db, () => {
      db.exec(SCHEMA);
      db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
  } else if (version < 2) {
    transaction(db, () => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS evaluations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          classe_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
          matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
          nature TEXT NOT NULL DEFAULT 'evaluation',
          periode TEXT NOT NULL,
          titre TEXT NOT NULL,
          date_evaluation TEXT NOT NULL,
          bareme REAL NOT NULL DEFAULT 20,
          coefficient REAL NOT NULL DEFAULT 1
        );
        CREATE INDEX IF NOT EXISTS idx_evaluations_classe ON evaluations(classe_id, periode);
        CREATE TABLE IF NOT EXISTS notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
          eleve_id INTEGER NOT NULL REFERENCES eleves(id) ON DELETE CASCADE,
          note REAL,
          appreciation TEXT,
          UNIQUE (evaluation_id, eleve_id)
        );
        CREATE INDEX IF NOT EXISTS idx_notes_eleve ON notes(eleve_id);
        PRAGMA user_version = 3;
      `);
    });
  } else if (version < 3) {
    transaction(db, () => {
      db.exec(`
        ALTER TABLE evaluations ADD COLUMN nature TEXT NOT NULL DEFAULT 'evaluation';
        PRAGMA user_version = 3;
      `);
    });
  }
}

const depth = new WeakMap();

/** Exécute `fn` dans une transaction (les appels imbriqués rejoignent la transaction en cours). */
export function transaction(db, fn) {
  if (depth.get(db)) return fn();
  depth.set(db, 1);
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    depth.set(db, 0);
  }
}

const clean = (value) => {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
};

export const all = (db, sql, ...params) =>
  db.prepare(sql).all(...params.map(clean)).map((row) => ({ ...row }));

export const get = (db, sql, ...params) => {
  const row = db.prepare(sql).get(...params.map(clean));
  return row ? { ...row } : null;
};

export const run = (db, sql, ...params) => db.prepare(sql).run(...params.map(clean));

// Les noms de tables et de colonnes viennent toujours du code, jamais de l'interface.
export function insert(db, table, values) {
  const columns = Object.keys(values);
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
  return Number(run(db, sql, ...columns.map((c) => values[c])).lastInsertRowid);
}

export function update(db, table, id, values) {
  const columns = Object.keys(values);
  const sql = `UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`;
  const result = run(db, sql, ...columns.map((c) => values[c]), id);
  if (!result.changes) throw new Error('Élément introuvable : il a peut-être été supprimé.');
  return id;
}
