import { describe, it, expect } from 'vitest';
import { RELEASE_NOTES } from './notes';
import { compareVersions } from './select';

describe('RELEASE_NOTES', () => {
  it('has notes for the version being built, so a release cannot forget them', () => {
    expect(RELEASE_NOTES[0].version).toBe(__APP_VERSION__);
  });

  it('goes newest first, without duplicates', () => {
    for (let i = 1; i < RELEASE_NOTES.length; i += 1) {
      expect(compareVersions(RELEASE_NOTES[i - 1].version, RELEASE_NOTES[i].version)).toBeGreaterThan(0);
    }
  });

  it('gives every version a date and at least one line', () => {
    for (const n of RELEASE_NOTES) {
      expect(n.items.length, n.version).toBeGreaterThan(0);
      expect(n.date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    }
  });

  it('uses plain words, no code and no em dash', () => {
    for (const { text } of RELEASE_NOTES.flatMap((n) => n.items)) {
      expect(text).not.toMatch(/`|\u2014|[a-z][A-Z]|\.(tsx?|json)\b/);
    }
  });
});
