import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHistory } from '../src/core/history';

describe('history', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('round-trips exact snapshot JSON strings through push, undo, and redo', () => {
    const history = createHistory();
    const s0 = '{"version": 3, "label": "café"}';
    const s1 = '{\n  "version": 3,\n  "label": "edited"\n}';
    const s2 = '{"version":3,"label":"edited twice"}';

    history.push(s0);
    history.push(s1);

    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);

    expect(history.undo(s2)).toBe(s1);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(true);

    expect(history.undo(s1)).toBe(s0);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);

    expect(history.redo(s0)).toBe(s1);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(true);

    expect(history.redo(s1)).toBe(s2);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);

    expect(history.undo(s2)).toBe(s1);
    expect(history.redo(s1)).toBe(s2);
  });

  it('returns null on empty undo and redo and keeps flags false', () => {
    const history = createHistory();

    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(history.undo('{"state":"current"}')).toBeNull();
    expect(history.redo('{"state":"current"}')).toBeNull();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
  });

  it('coalesces same-key pushes within 500 ms and undoes the burst to the pre-burst state in one step', () => {
    const history = createHistory();

    history.push('before-burst', 'opacity-slider', 1_000);
    history.push('burst-step-1', 'opacity-slider', 1_100);
    history.push('burst-step-2', 'opacity-slider', 1_200);

    expect(history.undo('burst-final')).toBe('before-burst');
    expect(history.canUndo()).toBe(false);
    expect(history.undo('before-burst')).toBeNull();

    expect(history.redo('before-burst')).toBe('burst-final');
    expect(history.canRedo()).toBe(false);
  });

  it('treats 500 ms as inclusive and 501 ms as a new entry', () => {
    const inclusive = createHistory();
    inclusive.push('s0', 'slider', 1_000);
    inclusive.push('s1', 'slider', 1_500);

    expect(inclusive.undo('s2')).toBe('s0');
    expect(inclusive.canUndo()).toBe(false);

    const exclusive = createHistory();
    exclusive.push('s0', 'slider', 1_000);
    exclusive.push('s1', 'slider', 1_501);

    expect(exclusive.undo('s2')).toBe('s1');
    expect(exclusive.undo('s1')).toBe('s0');
    expect(exclusive.canUndo()).toBe(false);
  });

  it('measures the 500 ms window from the latest coalesced push (updates lastPushMs)', () => {
    const history = createHistory();

    history.push('s0', 'field', 0);
    history.push('s1', 'field', 400);
    history.push('s2', 'field', 900);

    expect(history.undo('s3')).toBe('s0');
    expect(history.canUndo()).toBe(false);
  });

  it('does not coalesce different keys, missing keys, or keys separated by a keyless push', () => {
    const differentKeys = createHistory();
    differentKeys.push('s0', 'alpha', 100);
    differentKeys.push('s1', 'beta', 110);

    expect(differentKeys.undo('s2')).toBe('s1');
    expect(differentKeys.undo('s1')).toBe('s0');
    expect(differentKeys.canUndo()).toBe(false);

    const missingKeys = createHistory();
    missingKeys.push('s0', undefined, 100);
    missingKeys.push('s1', undefined, 110);

    expect(missingKeys.undo('s2')).toBe('s1');
    expect(missingKeys.undo('s1')).toBe('s0');
    expect(missingKeys.canUndo()).toBe(false);

    const interrupted = createHistory();
    interrupted.push('s0', 'slider', 100);
    interrupted.push('s1', undefined, 110);
    interrupted.push('s2', 'slider', 120);

    expect(interrupted.undo('s3')).toBe('s2');
    expect(interrupted.undo('s2')).toBe('s1');
    expect(interrupted.undo('s1')).toBe('s0');
    expect(interrupted.canUndo()).toBe(false);
  });

  it('clears redo on a new non-coalesced push after undo', () => {
    const history = createHistory();

    history.push('s0', 'move', 0);
    history.push('s1', 'move', 1_000);
    expect(history.undo('s2')).toBe('s1');
    expect(history.canRedo()).toBe(true);

    history.push('s1', undefined, 1_100);
    expect(history.canRedo()).toBe(false);
    expect(history.redo('branched')).toBeNull();
    expect(history.undo('branched')).toBe('s1');
    expect(history.undo('s1')).toBe('s0');
  });

  it('does not coalesce a new push after undo into a pre-undo entry and still clears redo', () => {
    const history = createHistory();

    history.push('s0', 'drag', 1_000);
    expect(history.undo('s1')).toBe('s0');
    expect(history.canRedo()).toBe(true);

    history.push('s0', 'drag', 1_050);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
    expect(history.undo('s1-new')).toBe('s0');
    expect(history.canUndo()).toBe(false);
  });

  it('drops oldest entries when the custom depth cap is exceeded', () => {
    const history = createHistory(3);

    for (let i = 0; i < 5; i += 1) {
      history.push(`snap-${i}`, undefined, i);
    }

    expect(history.undo('snap-5')).toBe('snap-4');
    expect(history.undo('snap-4')).toBe('snap-3');
    expect(history.undo('snap-3')).toBe('snap-2');
    expect(history.canUndo()).toBe(false);
    expect(history.undo('snap-2')).toBeNull();
  });

  it('caps depth at 60 by default', () => {
    const history = createHistory();

    for (let i = 0; i < 70; i += 1) {
      history.push(`snap-${i}`);
    }

    for (let i = 69; i >= 10; i -= 1) {
      expect(history.undo('current')).toBe(`snap-${i}`);
    }

    expect(history.canUndo()).toBe(false);
    expect(history.undo('current')).toBeNull();
  });

  it('uses Date.now() as the default clock when nowMs is omitted', () => {
    vi.useFakeTimers();
    const history = createHistory();

    vi.setSystemTime(10_000);
    history.push('s0', 'slider');

    vi.setSystemTime(10_500);
    history.push('s1', 'slider');

    vi.setSystemTime(11_001);
    history.push('s2', 'slider');

    expect(history.undo('s3')).toBe('s2');
    expect(history.undo('s2')).toBe('s0');
    expect(history.canUndo()).toBe(false);
  });
});
