export interface History {
  push(beforeJson: string, coalesceKey?: string, nowMs?: number): void;
  undo(currentJson: string): string | null;
  redo(currentJson: string): string | null;
  canUndo(): boolean;
  canRedo(): boolean;
}

const COALESCE_WINDOW_MS = 500;

/**
 * Pure snapshot undo/redo stacks storing exact JSON strings.
 * `push` records the state before an edit; same-key pushes within 500 ms
 * coalesce into the burst's original pre-edit snapshot.
 */
export function createHistory(limit = 60): History {
  const undoStack: string[] = [];
  const redoStack: string[] = [];
  let lastBurst: { key: string; timeMs: number } | null = null;

  return {
    push(beforeJson, coalesceKey, nowMs) {
      const timeMs = nowMs ?? Date.now();

      if (
        coalesceKey !== undefined &&
        lastBurst !== null &&
        lastBurst.key === coalesceKey &&
        timeMs - lastBurst.timeMs <= COALESCE_WINDOW_MS
      ) {
        lastBurst = { key: coalesceKey, timeMs };
        return;
      }

      undoStack.push(beforeJson);
      if (undoStack.length > limit) {
        undoStack.splice(0, undoStack.length - limit);
      }
      redoStack.length = 0;
      lastBurst =
        coalesceKey !== undefined ? { key: coalesceKey, timeMs } : null;
    },

    undo(currentJson) {
      const snapshot = undoStack.pop();
      if (snapshot === undefined) {
        return null;
      }
      redoStack.push(currentJson);
      lastBurst = null;
      return snapshot;
    },

    redo(currentJson) {
      const snapshot = redoStack.pop();
      if (snapshot === undefined) {
        return null;
      }
      undoStack.push(currentJson);
      if (undoStack.length > limit) {
        undoStack.splice(0, undoStack.length - limit);
      }
      lastBurst = null;
      return snapshot;
    },

    canUndo() {
      return undoStack.length > 0;
    },

    canRedo() {
      return redoStack.length > 0;
    },
  };
}
