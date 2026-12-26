import { describe, it, expect } from 'vitest';
import { createWriteQueue } from './writeQueue';

describe('createWriteQueue', () => {
  it('runs one task at a time, in order, and goes on after one that failed', async () => {
    const inTurn = createWriteQueue();
    const seen: string[] = [];
    const task = (name: string, fails = false) => async () => {
      seen.push(`${name} starts`);
      await new Promise((r) => setTimeout(r, 1));
      seen.push(`${name} ends`);
      if (fails) throw new Error(name);
      return name;
    };
    const results = await Promise.allSettled([inTurn(task('a')), inTurn(task('b', true)), inTurn(task('c'))]);
    expect(seen).toEqual(['a starts', 'a ends', 'b starts', 'b ends', 'c starts', 'c ends']);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  });
});
