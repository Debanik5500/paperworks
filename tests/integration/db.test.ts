import { randomUUID } from 'node:crypto';
import { openDB } from 'idb';
import { afterEach, describe, expect, it } from 'vitest';
import { DB_VERSION, deletePublication, listPublications, loadPublication, openPaperWorks, resetToSamples, savePublication, seedIfEmpty, STORE, type PaperWorksDatabase } from '../../src/storage/db';
import { addFrame, mapFrame, newPublication, newTextFrame } from '../../src/model/ops';
import { buildHarborBooklet, buildNightMarketPoster, buildSamples } from '../../src/samples/samples';

const open: PaperWorksDatabase[] = [];
const freshName = () => `pw-test-${randomUUID()}`;
async function db(name = freshName()) {
  const d = await openPaperWorks(name);
  open.push(d);
  return d;
}

afterEach(() => {
  while (open.length) open.pop()!.close();
});

const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-02-01T00:00:00.000Z';
const T3 = '2026-03-01T00:00:00.000Z';

describe('IndexedDB persistence', () => {
  it('creates the current schema version', async () => {
    const d = await db();
    expect(d.version).toBe(DB_VERSION);
    expect(d.objectStoreNames.contains(STORE)).toBe(true);
    expect([...d.transaction(STORE).store.indexNames]).toContain('byUpdated');
  });

  it('saves, reloads and reflects edits exactly (survives a reopen)', async () => {
    const name = freshName();
    let d = await db(name);
    let pub = newPublication('Reopen check', { width: 210, height: 297 }, T1);
    pub = addFrame(pub, 0, newTextFrame(10, 10, 'first draft'));
    await savePublication(d, pub, T2);
    d.close();
    open.pop();

    d = await db(name);
    const loaded = await loadPublication(d, pub.id);
    expect(loaded?.pages[0].frames[0]).toMatchObject({ kind: 'text', content: 'first draft' });
    expect(loaded?.updatedAt).toBe(T2);
  });

  it('lists publications newest first with page counts', async () => {
    const d = await db();
    await savePublication(d, { ...buildHarborBooklet(), id: 'old' }, T1);
    await savePublication(d, { ...buildNightMarketPoster(), id: 'new' }, T3);
    const list = await listPublications(d);
    expect(list.map((e) => e.id)).toEqual(['new', 'old']);
    expect(list.find((e) => e.id === 'old')?.pageCount).toBe(4);
  });

  it('rejects an invalid publication instead of storing it', async () => {
    const d = await db();
    const bad = mapFrame(buildNightMarketPoster(), 0, 'market-title', (f) => ({ ...f, x: 500 }));
    await expect(savePublication(d, bad, T1)).rejects.toThrow(/Refusing to save an invalid publication/);
    expect(await listPublications(d)).toHaveLength(0);
  });

  it('deletes a publication', async () => {
    const d = await db();
    const pub = buildHarborBooklet();
    await savePublication(d, pub, T1);
    await deletePublication(d, pub.id);
    expect(await loadPublication(d, pub.id)).toBeUndefined();
  });

  it('seeds the samples only into an empty database', async () => {
    const d = await db();
    expect(await seedIfEmpty(d, buildSamples())).toBe(true);
    expect(await listPublications(d)).toHaveLength(2);
    expect(await seedIfEmpty(d, [])).toBe(false);
    expect(await listPublications(d)).toHaveLength(2);
  });

  it('reset to samples replaces all stored content in one step', async () => {
    const d = await db();
    await savePublication(d, newPublication('Scratch', { width: 210, height: 297 }, T1), T1);
    await resetToSamples(d, buildSamples());
    const ids = (await listPublications(d)).map((e) => e.id).sort();
    expect(ids).toEqual(['sample-harbor-notes', 'sample-night-market']);
  });
});

describe('schema migration', () => {
  it('upgrades a version 1 database in place, keeping its rows and adding the index', async () => {
    const name = freshName();
    const legacy = await openDB(name, 1, {
      upgrade(database) {
        database.createObjectStore(STORE, { keyPath: 'id' });
      },
    });
    await legacy.put(STORE, { ...buildHarborBooklet(), id: 'legacy-doc', updatedAt: T1 });
    legacy.close();

    const upgraded = await openPaperWorks(name);
    open.push(upgraded);
    expect(upgraded.version).toBe(2);
    expect([...upgraded.transaction(STORE).store.indexNames]).toContain('byUpdated');
    const list = await listPublications(upgraded);
    expect(list).toEqual([expect.objectContaining({ id: 'legacy-doc', pageCount: 4 })]);
  });
});
