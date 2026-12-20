import { describe, expect, it } from 'vitest';
import { DefectsFound, exitCodeOf, failGate } from './defects.js';

const thrownBy = (run: () => void): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('exit codes of a gate', () => {
  it('is 2 when every file was read and some have defects', () => {
    const error = thrownBy(() => failGate({ summary: '3 defect(s).', next: [], unread: 0 }));
    expect(error).toBeInstanceOf(DefectsFound);
    expect(exitCodeOf(error)).toBe(2);
  });

  it('is 1 as soon as one file could not be read, defects or not', () => {
    const error = thrownBy(() => failGate({ summary: '3 defect(s).', next: ["svg: optikit svg check 'a.svg'"], unread: 1 }));
    expect(exitCodeOf(error)).toBe(1);
    // The command ends its line: an agent runs it as it stands.
    expect((error as Error).message).toBe(
      "3 defect(s). 1 file(s) could not be read, so the check is not complete.\nNext, svg: optikit svg check 'a.svg'",
    );
  });

  it('is 1 for any other error', () => {
    expect(exitCodeOf(new Error('nothing was checked'))).toBe(1);
    expect(exitCodeOf('text')).toBe(1);
  });
});
