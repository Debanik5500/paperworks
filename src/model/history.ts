import type { Publication } from './types';

export const MAX_HISTORY = 200;

export interface HistoryState {
  past: Publication[];
  present: Publication;
  future: Publication[];
  /** Key of the last committed change; consecutive commits with the same key merge into one undo step. */
  lastKey: string | null;
}

export type HistoryAction =
  | { type: 'commit'; pub: Publication; key?: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'replace'; pub: Publication };

export function initHistory(pub: Publication): HistoryState {
  return { past: [], present: pub, future: [], lastKey: null };
}

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'replace':
      return initHistory(action.pub);
    case 'commit': {
      if (action.pub === state.present) return state;
      if (action.key && action.key === state.lastKey) {
        // Same logical edit (e.g. typing): update the present state without a new undo step.
        return { ...state, present: action.pub, future: [] };
      }
      return {
        past: [...state.past, state.present].slice(-MAX_HISTORY),
        present: action.pub,
        future: [],
        lastKey: action.key ?? null,
      };
    }
    case 'undo': {
      const prev = state.past[state.past.length - 1];
      if (!prev) return state;
      return { past: state.past.slice(0, -1), present: prev, future: [state.present, ...state.future], lastKey: null };
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { past: [...state.past, state.present], present: next, future: rest, lastKey: null };
    }
  }
}
