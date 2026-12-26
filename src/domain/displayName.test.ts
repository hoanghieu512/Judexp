import { describe, it, expect } from 'vitest';
import { displayName } from './displayName';
import type { Entity } from './reduce';

function entity(kind: Entity['kind'], key: string, labels: string[]): Entity {
  return { kind, key, labels, firstSeen: '2026-10-16T10:00:00Z', lastSeen: '2026-10-16T10:00:00Z', encounters: [] };
}

describe('displayName', () => {
  it('keeps the name a restaurant was first written with', () => {
    expect(displayName(entity('restaurant', 'pho ngon q1', ['Phở Ngon Q1', '🍜 Phở Ngon Q1 😋']))).toBe('Phở Ngon Q1');
  });

  it('prefers a name written with its marks over one typed without', () => {
    expect(displayName(entity('restaurant', 'pho ngon', ['pho ngon', 'Phở Ngon']))).toBe('Phở Ngon');
  });

  it('keeps the surviving name after a merge, whichever of the two was met first', () => {
    const labels = ['Cơm tấm Ba Ghi Q7', 'Quán Cơm Tấm Ba Ghi'];
    expect(displayName(entity('restaurant', 'quán com tam ba ghi', labels))).toBe('Quán Cơm Tấm Ba Ghi');
    expect(displayName(entity('restaurant', 'quán com tam ba ghi', [...labels].reverse()))).toBe('Quán Cơm Tấm Ba Ghi');
  });

  it('names a dish by its own name', () => {
    expect(displayName(entity('dish', 'pho hoa::pho bo', ['Phở bò', 'PHỞ BÒ!']))).toBe('Phở bò');
  });

  it('names a driver by the newest name on the plate', () => {
    expect(displayName(entity('driver', '59H123456', ['Anh A', 'Anh B']))).toBe('Anh B');
  });

  it('falls back to the key when there is no label', () => {
    expect(displayName(entity('restaurant', 'pho hoa', []))).toBe('pho hoa');
  });
});
