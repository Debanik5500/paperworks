// IndexedDB persistence. The schema is versioned: DB_VERSION is bumped together with a
// migration step in `migrate`, which runs for every version the browser is upgrading from.
import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import type { Publication } from '../model/types';
import { validatePublication } from '../model/validate';

export const DB_NAME = 'paperworks';
export const DB_VERSION = 2;
export const STORE = 'publications';

export interface PaperWorksDB extends DBSchema {
  publications: {
    key: string;
    value: Publication;
    indexes: { byUpdated: string };
  };
}

export type PaperWorksDatabase = IDBPDatabase<PaperWorksDB>;

export interface LibraryEntry {
  id: string;
  title: string;
  updatedAt: string;
  pageCount: number;
}

/**
 * Schema history:
 *   v1: `publications` object store keyed by id.
 *   v2: adds the `byUpdated` index used for the library list (existing rows are kept as-is).
 */
export function migrate(db: PaperWorksDatabase, oldVersion: number, tx: IDBPTransaction<PaperWorksDB, StoreNames<PaperWorksDB>[], 'versionchange'>): void {
  if (oldVersion < 1) {
    db.createObjectStore(STORE, { keyPath: 'id' });
  }
  if (oldVersion < 2) {
    tx.objectStore(STORE).createIndex('byUpdated', 'updatedAt');
  }
}

export function openPaperWorks(name: string = DB_NAME): Promise<PaperWorksDatabase> {
  return openDB<PaperWorksDB>(name, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      migrate(db, oldVersion, tx);
    },
  });
}

export async function listPublications(db: PaperWorksDatabase): Promise<LibraryEntry[]> {
  const all = await db.getAllFromIndex(STORE, 'byUpdated');
  return all
    .reverse()
    .map((p) => ({ id: p.id, title: p.title, updatedAt: p.updatedAt, pageCount: p.pages.length }));
}

export async function loadPublication(db: PaperWorksDatabase, id: string): Promise<Publication | undefined> {
  const row = await db.get(STORE, id);
  if (!row) return undefined;
  const checked = validatePublication(row);
  if (!checked.ok) throw new Error(`Stored publication "${id}" is invalid: ${checked.errors[0]}`);
  return checked.value;
}

/** Validates and stores the publication with a fresh updatedAt. Returns the stored value. */
export async function savePublication(db: PaperWorksDatabase, pub: Publication, now: string): Promise<Publication> {
  const next = { ...pub, updatedAt: now };
  const checked = validatePublication(next);
  if (!checked.ok) throw new Error(`Refusing to save an invalid publication: ${checked.errors[0]}`);
  await db.put(STORE, checked.value);
  return checked.value;
}

export async function deletePublication(db: PaperWorksDatabase, id: string): Promise<void> {
  await db.delete(STORE, id);
}

/** Replaces every stored publication with the given samples in one transaction. */
export async function resetToSamples(db: PaperWorksDatabase, samples: Publication[]): Promise<void> {
  const tx = db.transaction(STORE, 'readwrite');
  await tx.store.clear();
  for (const s of samples) await tx.store.put(s);
  await tx.done;
}

/** Seeds the samples only when the database is empty (first run). */
export async function seedIfEmpty(db: PaperWorksDatabase, samples: Publication[]): Promise<boolean> {
  if ((await db.count(STORE)) > 0) return false;
  await resetToSamples(db, samples);
  return true;
}
