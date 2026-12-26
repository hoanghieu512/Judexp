import { describe, it, expect } from 'vitest';
import { compareVersions, recentNotes, unseenNotes, type ReleaseNote } from './select';

const note = (version: string): ReleaseNote => ({ version, date: '01/01/2026', items: [{ kind: 'fix', text: 'x' }] });
const NOTES = ['0.10.0', '0.9.1', '0.9.0', '0.8.0'].map(note);
const versions = (notes: ReleaseNote[]) => notes.map((n) => n.version);

describe('compareVersions', () => {
  it('compares by number, not by text', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBeGreaterThan(0);
    expect(compareVersions('0.9.0', '0.9.1')).toBeLessThan(0);
    expect(compareVersions('0.9.0', '0.9.0')).toBe(0);
  });
});

describe('unseenNotes', () => {
  it('shows every version skipped, newest first, three at most', () => {
    expect(versions(unseenNotes(NOTES, '0.9.0', '0.10.0'))).toEqual(['0.10.0', '0.9.1']);
    expect(versions(unseenNotes(NOTES, '0.1.0', '0.10.0'))).toEqual(['0.10.0', '0.9.1', '0.9.0']);
  });

  it('shows only the running version on a phone that never recorded one', () => {
    expect(versions(unseenNotes(NOTES, null, '0.10.0'))).toEqual(['0.10.0']);
  });

  it('shows nothing once seen, after a downgrade, or without a note', () => {
    expect(unseenNotes(NOTES, '0.10.0', '0.10.0')).toEqual([]);
    expect(unseenNotes(NOTES, '0.10.0', '0.9.1')).toEqual([]);
    expect(unseenNotes(NOTES, null, '0.11.0')).toEqual([]);
  });
});

describe('recentNotes', () => {
  it('gives the three latest up to the running version', () => {
    expect(versions(recentNotes(NOTES, '0.10.0'))).toEqual(['0.10.0', '0.9.1', '0.9.0']);
    expect(versions(recentNotes(NOTES, '0.9.0'))).toEqual(['0.9.0', '0.8.0']);
  });
});
