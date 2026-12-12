import { describe, expect, it } from 'vitest';
import { historyReducer, initHistory, MAX_HISTORY } from '../../src/model/history';
import { newPublication, setPageSize } from '../../src/model/ops';

const base = newPublication('H', { width: 210, height: 297 }, '2026-01-01T00:00:00.000Z');

describe('history reducer', () => {
  it('undoes and redoes commits', () => {
    const a = setPageSize(base, { width: 148, height: 210 });
    const b = setPageSize(base, { width: 216, height: 279 });
    let s = historyReducer(initHistory(base), { type: 'commit', pub: a });
    s = historyReducer(s, { type: 'commit', pub: b });
    expect(s.present).toBe(b);
    s = historyReducer(s, { type: 'undo' });
    expect(s.present).toBe(a);
    s = historyReducer(s, { type: 'undo' });
    expect(s.present).toBe(base);
    s = historyReducer(s, { type: 'redo' });
    expect(s.present).toBe(a);
  });

  it('merges consecutive commits with the same key into one undo step', () => {
    let s = initHistory(base);
    for (const w of [150, 160, 170]) {
      s = historyReducer(s, { type: 'commit', pub: setPageSize(base, { width: w, height: 200 }), key: 'title' });
    }
    expect(s.past).toHaveLength(1);
    s = historyReducer(s, { type: 'undo' });
    expect(s.present).toBe(base);
  });

  it('clears the redo stack on a new commit', () => {
    const a = setPageSize(base, { width: 148, height: 210 });
    let s = historyReducer(initHistory(base), { type: 'commit', pub: a });
    s = historyReducer(s, { type: 'undo' });
    s = historyReducer(s, { type: 'commit', pub: setPageSize(base, { width: 100, height: 100 }) });
    expect(s.future).toHaveLength(0);
  });

  it('bounds the undo stack', () => {
    let s = initHistory(base);
    for (let i = 0; i < MAX_HISTORY + 20; i++) {
      s = historyReducer(s, { type: 'commit', pub: setPageSize(base, { width: 50 + i, height: 60 }) });
    }
    expect(s.past).toHaveLength(MAX_HISTORY);
  });

  it('replace resets the history', () => {
    let s = historyReducer(initHistory(base), { type: 'commit', pub: setPageSize(base, { width: 148, height: 210 }) });
    s = historyReducer(s, { type: 'replace', pub: base });
    expect(s.past).toHaveLength(0);
    expect(s.present).toBe(base);
  });
});
